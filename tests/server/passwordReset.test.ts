import { describe, it, expect, vi, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { passwordResetTokens, sessions, users } from '../../server/db/schema';
import { FORGOT_RESPONSE, hashResetToken } from '../../server/routes/passwordReset';
import { PASSWORD, buildMailWorld, cookieFrom, settle, type MailWorld } from './mailHarness';

/** Forgot password by email: what it reveals, where the link points, and how a link is spent. */

const PUBLIC_URL = 'https://inventory.example.com';
const NEW_PASSWORD = 'a different long password';

afterEach(() => {
  vi.restoreAllMocks();
});

/** An operator who has set up email, and a second person who will forget their password. */
async function readyWorld(publicUrl: string | null = PUBLIC_URL) {
  const world = await buildMailWorld({ publicUrl });
  const ops = await world.signUp('ops@example.com');
  await world.configureEmail(ops.cookie);
  const member = await world.signUp('member@example.com');
  return { world, ops, member };
}

const forgot = (world: MailWorld, email: string, headers: Record<string, string> = {}) =>
  world.app.request('/api/auth/forgot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ email }),
  });

const reset = (world: MailWorld, token: string, password = NEW_PASSWORD) =>
  world.json('/api/auth/reset', 'POST', { token, password });

/** The token in the most recent reset email. */
async function linkToken(world: MailWorld): Promise<string> {
  await vi.waitFor(() =>
    expect(world.sent.some((s) => s.message.subject.startsWith('Reset'))).toBe(true)
  );
  const message = world.sent.filter((s) => s.message.subject.startsWith('Reset')).at(-1)!.message;
  const match = /\/reset-password\?token=([A-Za-z0-9_-]+)/.exec(message.text);
  return match![1]!;
}

const login = (world: MailWorld, email: string, password: string) =>
  world.json('/api/auth/login', 'POST', { email, password });

describe('POST /api/auth/forgot', () => {
  it('answers identically for an existing, missing, SSO-only and unconfigured account', async () => {
    const { world, member } = await readyWorld();
    await world.db
      .insert(users)
      .values({ id: 'sso', email: 'sso@example.com', name: 'SSO', passwordHash: null });
    const unconfigured = await buildMailWorld({ publicUrl: PUBLIC_URL });
    await unconfigured.signUp('member@example.com');
    const noPublicUrl = (await readyWorld(null)).world;

    const answers = [
      await forgot(world, 'member@example.com'),
      await forgot(world, 'nobody@example.com'),
      await forgot(world, 'sso@example.com'),
      await forgot(unconfigured, 'member@example.com'),
      await forgot(noPublicUrl, 'member@example.com'),
    ];
    for (const res of answers) {
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(FORGOT_RESPONSE);
    }

    await linkToken(world);
    await settle();
    const resetMails = (w: MailWorld) =>
      w.sent.filter((s) => s.message.subject.startsWith('Reset'));
    expect(resetMails(world).map((s) => s.message.to)).toEqual(['member@example.com']);
    expect(unconfigured.sent).toEqual([]);
    expect(resetMails(noPublicUrl)).toEqual([]);
    expect(
      await world.db.select().from(passwordResetTokens).where(eq(passwordResetTokens.userId, 'sso'))
    ).toEqual([]);
    expect(member.id).toBeTruthy();
  });

  it('builds the link from PUBLIC_URL, never from the Host header', async () => {
    const { world } = await readyWorld(`${PUBLIC_URL}/`);
    await forgot(world, 'member@example.com', {
      host: 'attacker.example',
      origin: 'https://attacker.example',
      'x-forwarded-host': 'attacker.example',
    });
    const token = await linkToken(world);
    const text = world.sent.at(-1)!.message.text;
    expect(text).toContain(`${PUBLIC_URL}/reset-password?token=${token}`);
    expect(text).not.toContain('attacker');
  });

  it('stores only a hash of the token, expiring in 30 minutes', async () => {
    const { world, member } = await readyWorld();
    const before = Date.now();
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);

    const [row] = await world.db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, member.id));
    expect(row?.tokenHash).toBe(hashResetToken(token));
    expect(row?.tokenHash).not.toContain(token);
    const ttl = Date.parse(row!.expiresAt) - before;
    expect(ttl).toBeGreaterThan(29 * 60_000);
    expect(ttl).toBeLessThanOrEqual(30 * 60_000 + 5_000);
  });

  it('rate-limits per email address', async () => {
    const { world } = await readyWorld();
    for (let i = 0; i < 3; i++) {
      expect((await forgot(world, 'member@example.com')).status).toBe(200);
    }
    expect((await forgot(world, 'MEMBER@example.com')).status).toBe(429);
    expect((await forgot(world, 'other@example.com')).status).toBe(200);
  });

  it('rate-limits per IP across addresses', async () => {
    const { world } = await readyWorld();
    for (let i = 0; i < 10; i++) {
      expect((await forgot(world, `person${i}@example.com`)).status).toBe(200);
    }
    expect((await forgot(world, 'one-more@example.com')).status).toBe(429);
  });

  it('refuses something that is not an email address', async () => {
    const { world } = await readyWorld();
    expect((await forgot(world, 'nope')).status).toBe(400);
  });

  it('is open to someone who still has to change a temporary password', async () => {
    const { world, member } = await readyWorld();
    await world.db.update(users).set({ mustChangePassword: true }).where(eq(users.id, member.id));
    const res = await world.app.request('/api/auth/forgot', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: member.cookie },
      body: JSON.stringify({ email: 'member@example.com' }),
    });
    expect(res.status).toBe(200);
  });
});

describe('POST /api/auth/reset', () => {
  it('sets the password, signs out everywhere, and does not sign in', async () => {
    const { world, member } = await readyWorld();
    await world.db.update(users).set({ mustChangePassword: true }).where(eq(users.id, member.id));
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);

    const res = await reset(world, token);
    expect(res.status).toBe(200);
    expect(cookieFrom(res)).toBe('');
    expect(await world.db.select().from(sessions).where(eq(sessions.userId, member.id))).toEqual(
      []
    );
    const [user] = await world.db.select().from(users).where(eq(users.id, member.id));
    expect(user?.mustChangePassword).toBe(false);

    expect((await login(world, 'member@example.com', PASSWORD)).status).toBe(401);
    expect((await login(world, 'member@example.com', NEW_PASSWORD)).status).toBe(200);
  });

  it('sends a password-changed notice', async () => {
    const { world } = await readyWorld();
    await forgot(world, 'member@example.com');
    await reset(world, await linkToken(world));
    await vi.waitFor(() =>
      expect(world.sent.at(-1)?.message.subject).toBe('Your Brassworth password was changed')
    );
    expect(world.sent.at(-1)?.message.to).toBe('member@example.com');
  });

  it('works once only', async () => {
    const { world } = await readyWorld();
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);

    expect((await reset(world, token)).status).toBe(200);
    const again = await reset(world, token, 'yet another long password');
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: 'That reset link is invalid or has expired.' });
  });

  it('is cancelled when the password is changed while signed in', async () => {
    const { world, member } = await readyWorld();
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);

    const changed = await world.json(
      '/api/auth/password',
      'POST',
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      member.cookie
    );
    expect(changed.status).toBe(200);

    expect((await reset(world, token, 'an attacker chosen password')).status).toBe(400);
    expect((await login(world, 'member@example.com', NEW_PASSWORD)).status).toBe(200);
  });

  it('refuses an expired link', async () => {
    const { world, member } = await readyWorld();
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);
    await world.db
      .update(passwordResetTokens)
      .set({ expiresAt: new Date(Date.now() - 1000).toISOString() })
      .where(eq(passwordResetTokens.userId, member.id));

    const res = await reset(world, token);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'That reset link is invalid or has expired.' });
  });

  it('invalidates an older link when a new one is sent', async () => {
    const { world } = await readyWorld();
    await forgot(world, 'member@example.com');
    const first = await linkToken(world);
    await forgot(world, 'member@example.com');
    await vi.waitFor(() =>
      expect(world.sent.filter((s) => s.message.subject.startsWith('Reset'))).toHaveLength(2)
    );
    const second = await linkToken(world);
    expect(second).not.toBe(first);

    expect((await reset(world, first)).status).toBe(400);
    expect((await reset(world, second)).status).toBe(200);
  });

  it('refuses a made-up token with the same message', async () => {
    const { world } = await readyWorld();
    const res = await reset(world, 'made-up-token');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'That reset link is invalid or has expired.' });
    expect((await world.json('/api/auth/reset', 'POST', {})).status).toBe(400);
  });

  it('applies the sign-up password rules and leaves the link usable', async () => {
    const { world } = await readyWorld();
    await forgot(world, 'member@example.com');
    const token = await linkToken(world);

    const short = await reset(world, token, 'too short');
    expect(short.status).toBe(400);
    expect(await short.json()).toEqual({ error: 'Choose a password of at least 12 characters.' });
    expect((await reset(world, token, 'x'.repeat(1025))).status).toBe(400);
    expect((await reset(world, token)).status).toBe(200);
  });

  it('rate-limits repeated bad tokens per IP', async () => {
    const { world } = await readyWorld();
    for (let i = 0; i < 10; i++) {
      expect((await reset(world, `guess-${i}`)).status).toBe(400);
    }
    expect((await reset(world, 'guess-final')).status).toBe(429);
  });
});

describe('GET /api/auth/config', () => {
  it.each([
    ['email configured and PUBLIC_URL set', PUBLIC_URL, true, true],
    ['no PUBLIC_URL', null, true, false],
    ['email not configured', PUBLIC_URL, false, false],
  ])('passwordResetByEmail with %s', async (_label, publicUrl, configure, expected) => {
    const world = await buildMailWorld({ publicUrl });
    const ops = await world.signUp('ops@example.com');
    if (configure) await world.configureEmail(ops.cookie);
    const config = (await (await world.app.request('/api/auth/config')).json()) as {
      passwordResetByEmail: boolean;
    };
    expect(config.passwordResetByEmail).toBe(expected);
  });
});

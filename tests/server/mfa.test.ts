import { describe, it, expect, beforeEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { createApp, type AppOptions } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import { mfaBackupCodes, sessions, users } from '../../server/db/schema';
import { createSecretBox } from '../../server/auth/secretBox';
import { base32Decode, hotp, timeStep } from '../../server/auth/totp';
import { generateSessionToken, hashSessionToken, sessionExpiry } from '../../server/auth/session';
import { resetPassword } from '../../server/auth/resetPassword';
import { resetMfa } from '../../server/auth/resetMfa';

const PASSWORD = 'correct horse battery staple';
const EMAIL = 'two@example.com';
const JSON_HEADERS = { 'content-type': 'application/json' };
const START = 1_700_000_000_000;

let db: Database;
let app: ReturnType<typeof createApp>;
let clock: number;
const box = createSecretBox(randomBytes(32));

async function build(options: Partial<AppOptions> = {}) {
  const created = createDatabase(':memory:');
  await migrate(created.client);
  db = created.db;
  clock = START;
  app = createApp({ db, secretBox: box, now: () => clock, ...options });
}

beforeEach(() => build());

const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

const post = (path: string, body: unknown, cookie = '') =>
  app.request(path, {
    method: 'POST',
    headers: cookie ? { ...JSON_HEADERS, cookie } : JSON_HEADERS,
    body: JSON.stringify(body),
  });

const codeFor = (secret: string, at = clock) => hotp(base32Decode(secret), timeStep(at));

/** Move to the next 30-second step, so the next code is not a replay of the last. */
const tick = () => {
  clock += 30_000;
};

async function signUp(email = EMAIL): Promise<string> {
  const res = await post('/api/auth/signup', { email, name: 'Two Step', password: PASSWORD });
  expect(res.status).toBe(201);
  return cookieOf(res);
}

async function enable(cookie: string): Promise<{ secret: string; backupCodes: string[] }> {
  const setup = await post('/api/auth/mfa/setup', {}, cookie);
  expect(setup.status).toBe(200);
  const { secret } = (await setup.json()) as { secret: string };
  const res = await post(
    '/api/auth/mfa/enable',
    { password: PASSWORD, code: codeFor(secret) },
    cookie
  );
  expect(res.status).toBe(200);
  const { backupCodes } = (await res.json()) as { backupCodes: string[] };
  tick();
  return { secret, backupCodes };
}

async function passwordStep(email = EMAIL): Promise<string> {
  const res = await post('/api/auth/login', { email, password: PASSWORD });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { mfaRequired?: boolean; mfaToken?: string };
  expect(body.mfaRequired).toBe(true);
  return body.mfaToken!;
}

const codeStep = (mfaToken: string, code: string) =>
  post('/api/auth/login/mfa', { mfaToken, code });

const me = async (cookie: string) => {
  const res = await app.request('/api/auth/me', { headers: { cookie } });
  return { status: res.status, body: (await res.json()) as { user?: Record<string, unknown> } };
};

const userRow = async (email = EMAIL) =>
  (await db.select().from(users).where(eq(users.email, email)).limit(1))[0]!;

describe('setting up two-step sign-in', () => {
  it('returns a secret and an otpauth link, held as pending until confirmed', async () => {
    const cookie = await signUp();
    const res = await post('/api/auth/mfa/setup', {}, cookie);

    expect(res.status).toBe(200);
    const { secret, otpauthUrl } = (await res.json()) as { secret: string; otpauthUrl: string };
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(otpauthUrl).toBe(
      `otpauth://totp/Brassworth:two%40example.com?secret=${secret}&issuer=Brassworth&algorithm=SHA1&digits=6&period=30`
    );
    const row = await userRow();
    expect(row.mfaSecretSealed).toBeNull();
    expect(row.mfaPendingSealed).not.toContain(secret);
    expect(box.open(row.mfaPendingSealed!)).toBe(secret);
    expect((await me(cookie)).body.user?.mfaEnabled).toBe(false);
  });

  it('needs a session', async () => {
    expect((await post('/api/auth/mfa/setup', {})).status).toBe(401);
    expect(
      (await post('/api/auth/mfa/enable', { password: PASSWORD, code: '123456' })).status
    ).toBe(401);
  });

  it('refuses the wrong password and the wrong code, then enables with both right', async () => {
    const cookie = await signUp();
    const setup = await post('/api/auth/mfa/setup', {}, cookie);
    const { secret } = (await setup.json()) as { secret: string };

    const wrongPassword = await post(
      '/api/auth/mfa/enable',
      { password: 'not my password at all', code: codeFor(secret) },
      cookie
    );
    expect(wrongPassword.status).toBe(403);
    expect(((await wrongPassword.json()) as { error: string }).error).toMatch(/password/i);

    const wrong = codeFor(secret) === '000000' ? '111111' : '000000';
    const wrongCode = await post(
      '/api/auth/mfa/enable',
      { password: PASSWORD, code: wrong },
      cookie
    );
    expect(wrongCode.status).toBe(403);
    expect(((await wrongCode.json()) as { error: string }).error).toBe('That code is not right.');
    expect((await userRow()).mfaSecretSealed).toBeNull();

    const ok = await post(
      '/api/auth/mfa/enable',
      { password: PASSWORD, code: codeFor(secret) },
      cookie
    );
    expect(ok.status).toBe(200);
    const { backupCodes } = (await ok.json()) as { backupCodes: string[] };
    expect(backupCodes).toHaveLength(10);
    expect((await me(cookie)).body.user?.mfaEnabled).toBe(true);
  });

  it('stores the secret sealed, never plain, and never hands it out again', async () => {
    const cookie = await signUp();
    const { secret, backupCodes } = await enable(cookie);

    const row = await userRow();
    expect(row.mfaPendingSealed).toBeNull();
    expect(row.mfaEnabledAt).not.toBeNull();
    expect(row.mfaSecretSealed).not.toContain(secret);
    expect(box.open(row.mfaSecretSealed!)).toBe(secret);

    const stored = await db.select().from(mfaBackupCodes).where(eq(mfaBackupCodes.userId, row.id));
    expect(stored).toHaveLength(10);
    for (const code of backupCodes) {
      expect(stored.some((s) => s.codeHash.includes(code.replace('-', '')))).toBe(false);
    }

    const again = await post('/api/auth/mfa/setup', {}, cookie);
    expect(again.status).toBe(409);
    expect(JSON.stringify(await again.json())).not.toContain(secret);
    expect(JSON.stringify((await me(cookie)).body)).not.toContain(secret);
  });

  it('asks for setup again when enable comes without a pending secret', async () => {
    const cookie = await signUp();
    const res = await post('/api/auth/mfa/enable', { password: PASSWORD, code: '123456' }, cookie);
    expect(res.status).toBe(400);
  });

  it('rate limits guesses at enable, sharing the password budget', async () => {
    const cookie = await signUp();
    await post('/api/auth/mfa/setup', {}, cookie);
    for (let i = 0; i < 5; i++) {
      await post('/api/auth/mfa/enable', { password: 'wrong password here', code: '1' }, cookie);
    }
    const res = await post('/api/auth/mfa/enable', { password: PASSWORD, code: '123456' }, cookie);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });

  it('refuses accounts that sign in only through an identity provider', async () => {
    const id = 'sso-user';
    await db
      .insert(users)
      .values({ id, email: 'sso@example.com', name: 'SSO', passwordHash: null });
    const token = generateSessionToken();
    await db
      .insert(sessions)
      .values({ tokenHash: hashSessionToken(token), userId: id, expiresAt: sessionExpiry() });
    const cookie = `brassworth_session=${token}`;

    const setup = await post('/api/auth/mfa/setup', {}, cookie);
    expect(setup.status).toBe(400);
    expect(((await setup.json()) as { error: string }).error).toMatch(/identity provider/);
    expect((await me(cookie)).body.user).toMatchObject({ hasPassword: false, mfaEnabled: false });
    expect((await userRow('sso@example.com')).mfaPendingSealed).toBeNull();
  });
});

describe('signing in with two-step on', () => {
  it('stops after the password with a token and no session', async () => {
    await enable(await signUp());
    const res = await post('/api/auth/login', { email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ mfaRequired: true, mfaToken: expect.any(String) });
    expect(body.user).toBeUndefined();
  });

  it('still answers a wrong password exactly as before', async () => {
    await enable(await signUp());
    const res = await post('/api/auth/login', { email: EMAIL, password: 'not the password' });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Email address or password is incorrect.' });
  });

  it('signs in with a current code: cookie, user, and a working session', async () => {
    const { secret } = await enable(await signUp());
    const token = await passwordStep();

    const res = await codeStep(token, codeFor(secret));
    expect(res.status).toBe(200);
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^brassworth_session=/);
    expect(((await res.json()) as { user: Record<string, unknown> }).user).toMatchObject({
      email: EMAIL,
      mustChangePassword: false,
      hasPassword: true,
      mfaEnabled: true,
    });
    expect((await me(cookie)).status).toBe(200);
  });

  it('accepts a code from the previous step, for a slow phone clock', async () => {
    const { secret } = await enable(await signUp());
    tick(); // enable spent the step before this one
    const token = await passwordStep();
    expect((await codeStep(token, codeFor(secret, clock - 30_000))).status).toBe(200);
  });

  it('refuses a code that was already used', async () => {
    const { secret } = await enable(await signUp());
    const code = codeFor(secret);
    expect((await codeStep(await passwordStep(), code)).status).toBe(200);

    const replay = await codeStep(await passwordStep(), code);
    expect(replay.status).toBe(403);
    expect(replay.headers.get('set-cookie')).toBeNull();
    expect(await replay.json()).toEqual({ error: 'That code is not right.' });
  });

  it('refuses the code enable consumed, too', async () => {
    const cookie = await signUp();
    const setup = await post('/api/auth/mfa/setup', {}, cookie);
    const { secret } = (await setup.json()) as { secret: string };
    const code = codeFor(secret);
    await post('/api/auth/mfa/enable', { password: PASSWORD, code }, cookie);
    expect((await codeStep(await passwordStep(), code)).status).toBe(403);
  });

  it('a token is single use', async () => {
    const { secret } = await enable(await signUp());
    const token = await passwordStep();
    expect((await codeStep(token, codeFor(secret))).status).toBe(200);
    tick();
    const again = await codeStep(token, codeFor(secret));
    expect(again.status).toBe(401);
    expect(((await again.json()) as { code: string }).code).toBe('mfa_restart');
  });

  it('a token expires after five minutes', async () => {
    const { secret } = await enable(await signUp());
    const token = await passwordStep();
    clock += 5 * 60 * 1000;

    const res = await codeStep(token, codeFor(secret));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: 'Your sign-in timed out. Enter your password again.',
      code: 'mfa_restart',
    });
  });

  it('an invented token gets nothing', async () => {
    const { secret } = await enable(await signUp());
    const res = await codeStep('not-a-real-token', codeFor(secret));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('burns the token after five wrong codes and holds the account for the window', async () => {
    const { secret } = await enable(await signUp());
    const token = await passwordStep();
    const wrong = codeFor(secret) === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i++) expect((await codeStep(token, wrong)).status).toBe(403);
    const fifth = await codeStep(token, wrong);
    expect(fifth.status).toBe(429);
    expect(fifth.headers.get('retry-after')).toBeTruthy();

    // The right code no longer helps: the token is gone.
    const burned = await codeStep(token, codeFor(secret));
    expect(burned.status).toBe(401);
    expect(((await burned.json()) as { code: string }).code).toBe('mfa_restart');

    // A fresh password step is still held by the per-account limit.
    const fresh = await passwordStep();
    expect((await codeStep(fresh, codeFor(secret))).status).toBe(429);

    clock += 15 * 60 * 1000;
    expect((await codeStep(await passwordStep(), codeFor(secret))).status).toBe(200);
  });

  it('limits wrong codes per IP across accounts', async () => {
    const wrongFor = (secret: string) => (codeFor(secret) === '000000' ? '111111' : '000000');
    const accounts: Array<{ email: string; secret: string }> = [];
    for (let i = 0; i < 6; i++) {
      const email = `ip${i}@example.com`;
      const { secret } = await enable(await signUp(email));
      accounts.push({ email, secret });
    }
    // Four wrong codes on each of five accounts: 20 from one IP.
    for (const { email, secret } of accounts.slice(0, 5)) {
      const token = await passwordStep(email);
      for (let i = 0; i < 4; i++) await codeStep(token, wrongFor(secret));
    }
    const last = accounts[5]!;
    const res = await codeStep(await passwordStep(last.email), codeFor(last.secret));
    expect(res.status).toBe(429);
  });

  it('keeps the password-step limiter as it was: five failures lock that email', async () => {
    await enable(await signUp());
    for (let i = 0; i < 5; i++) {
      await post('/api/auth/login', { email: EMAIL, password: 'wrong password here' });
    }
    const res = await post('/api/auth/login', { email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(429);
  });

  it('a correct password clears that email’s failures even though the code step follows', async () => {
    await enable(await signUp());
    for (let i = 0; i < 4; i++) {
      await post('/api/auth/login', { email: EMAIL, password: 'wrong password here' });
    }
    await passwordStep();
    for (let i = 0; i < 4; i++) {
      await post('/api/auth/login', { email: EMAIL, password: 'wrong password here' });
    }
    expect((await post('/api/auth/login', { email: EMAIL, password: PASSWORD })).status).toBe(200);
  });

  it('accepts each backup code once, typed loosely', async () => {
    const { backupCodes } = await enable(await signUp());
    const [first] = backupCodes as [string];

    const res = await codeStep(await passwordStep(), ` ${first.toLowerCase()} `);
    expect(res.status).toBe(200);
    expect(cookieOf(res)).toMatch(/^brassworth_session=/);

    expect((await codeStep(await passwordStep(), first)).status).toBe(403);
    const row = await userRow();
    const used = await db.select().from(mfaBackupCodes).where(eq(mfaBackupCodes.userId, row.id));
    expect(used.filter((c) => c.usedAt !== null)).toHaveLength(1);
  });

  it('honours mustChangePassword after the code step', async () => {
    const cookie = await signUp();
    const { secret } = await enable(cookie);
    const reset = await resetPassword(db, EMAIL);
    if (reset.status !== 'ok') throw new Error('reset failed');

    // The operator reset changes the password, not the second factor.
    const login = await post('/api/auth/login', {
      email: EMAIL,
      password: reset.temporaryPassword,
    });
    const body = (await login.json()) as { mfaRequired?: boolean; mfaToken: string };
    expect(login.headers.get('set-cookie')).toBeNull();
    expect(body.mfaRequired).toBe(true);
    expect((await userRow()).mfaSecretSealed).not.toBeNull();

    const res = await codeStep(body.mfaToken, codeFor(secret));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { user: { mustChangePassword: boolean } }).user).toMatchObject({
      mustChangePassword: true,
    });
    const blocked = await app.request('/api/orgs', { headers: { cookie: cookieOf(res) } });
    expect(blocked.status).toBe(403);
  });

  it('asks to start over when two-step was reset between the steps', async () => {
    const { secret } = await enable(await signUp());
    const token = await passwordStep();
    await resetMfa(db, EMAIL);
    const res = await codeStep(token, codeFor(secret));
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe('mfa_restart');
  });

  it('rejects a malformed code step body', async () => {
    expect((await post('/api/auth/login/mfa', { mfaToken: 'x' })).status).toBe(400);
    expect((await post('/api/auth/login/mfa', null)).status).toBe(400);
  });
});

describe('turning two-step off and replacing backup codes', () => {
  it('disable needs the password and a current code', async () => {
    const cookie = await signUp();
    const { secret } = await enable(cookie);

    const noCode = await post('/api/auth/mfa/disable', { password: PASSWORD }, cookie);
    expect(noCode.status).toBe(400);
    const wrongPassword = await post(
      '/api/auth/mfa/disable',
      { password: 'wrong password here', code: codeFor(secret) },
      cookie
    );
    expect(wrongPassword.status).toBe(403);
    const wrongCode = await post(
      '/api/auth/mfa/disable',
      { password: PASSWORD, code: 'NOPE' },
      cookie
    );
    expect(wrongCode.status).toBe(403);
    expect((await userRow()).mfaSecretSealed).not.toBeNull();

    const ok = await post(
      '/api/auth/mfa/disable',
      { password: PASSWORD, code: codeFor(secret) },
      cookie
    );
    expect(ok.status).toBe(200);

    const row = await userRow();
    expect(row).toMatchObject({
      mfaSecretSealed: null,
      mfaPendingSealed: null,
      mfaEnabledAt: null,
      mfaLastStep: null,
    });
    expect(await db.select().from(mfaBackupCodes)).toHaveLength(0);
    expect((await me(cookie)).body.user?.mfaEnabled).toBe(false);

    const login = await post('/api/auth/login', { email: EMAIL, password: PASSWORD });
    expect(cookieOf(login)).toMatch(/^brassworth_session=/);
  });

  it('disable also takes a backup code', async () => {
    const cookie = await signUp();
    const { backupCodes } = await enable(cookie);
    const res = await post(
      '/api/auth/mfa/disable',
      { password: PASSWORD, code: backupCodes[3] },
      cookie
    );
    expect(res.status).toBe(200);
  });

  it('disable on an account without two-step says so', async () => {
    const cookie = await signUp();
    const res = await post('/api/auth/mfa/disable', { password: PASSWORD, code: '123456' }, cookie);
    expect(res.status).toBe(400);
  });

  it('regenerating replaces every backup code', async () => {
    const cookie = await signUp();
    const { secret, backupCodes: old } = await enable(cookie);

    const refused = await post(
      '/api/auth/mfa/backup-codes',
      { password: PASSWORD, code: '1' },
      cookie
    );
    expect(refused.status).toBe(403);

    const res = await post(
      '/api/auth/mfa/backup-codes',
      { password: PASSWORD, code: codeFor(secret) },
      cookie
    );
    expect(res.status).toBe(200);
    const { backupCodes } = (await res.json()) as { backupCodes: string[] };
    expect(backupCodes).toHaveLength(10);
    expect(backupCodes.some((code) => old.includes(code))).toBe(false);
    expect(await db.select().from(mfaBackupCodes)).toHaveLength(10);

    expect((await codeStep(await passwordStep(), old[0]!)).status).toBe(403);
    expect((await codeStep(await passwordStep(), backupCodes[0]!)).status).toBe(200);
  });
});

describe('operator resets', () => {
  it('reset-password leaves two-step on', async () => {
    await enable(await signUp());
    const outcome = await resetPassword(db, EMAIL);
    expect(outcome.status).toBe('ok');
    expect((await userRow()).mfaSecretSealed).not.toBeNull();
  });

  it('reset-mfa clears the secret and codes and signs the account out everywhere', async () => {
    const cookie = await signUp();
    await enable(cookie);

    expect(await resetMfa(db, `  ${EMAIL.toUpperCase()} `)).toEqual({ status: 'ok', email: EMAIL });

    expect((await me(cookie)).status).toBe(401);
    expect((await userRow()).mfaSecretSealed).toBeNull();
    expect(await db.select().from(mfaBackupCodes)).toHaveLength(0);
    const login = await post('/api/auth/login', { email: EMAIL, password: PASSWORD });
    expect(cookieOf(login)).toMatch(/^brassworth_session=/);
  });

  it('reset-mfa reports unknown accounts and accounts without two-step', async () => {
    expect(await resetMfa(db, 'nobody@example.com')).toEqual({ status: 'not-found' });
    const cookie = await signUp();
    expect(await resetMfa(db, EMAIL)).toEqual({ status: 'not-enabled' });
    expect((await me(cookie)).status).toBe(200);
  });

  it('deleting the account takes its backup codes with it', async () => {
    const cookie = await signUp();
    await enable(cookie);
    const res = await app.request('/api/auth/me', {
      method: 'DELETE',
      headers: { ...JSON_HEADERS, cookie },
      body: JSON.stringify({ password: PASSWORD }),
    });
    expect(res.status).toBe(200);
    expect(await db.select().from(mfaBackupCodes)).toHaveLength(0);
  });
});

describe('migration', () => {
  it('adds the two-step columns to a database created before them', async () => {
    const created = createDatabase(':memory:');
    await created.client.execute(
      `CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL,
        password_hash TEXT, created_at TEXT NOT NULL DEFAULT (current_timestamp),
        updated_at TEXT NOT NULL DEFAULT (current_timestamp))`
    );
    await migrate(created.client);
    await migrate(created.client);
    const info = await created.client.execute('PRAGMA table_info(users)');
    const columns = info.rows.map((row) => row.name);
    for (const column of [
      'mfa_secret_sealed',
      'mfa_pending_sealed',
      'mfa_enabled_at',
      'mfa_last_step',
    ]) {
      expect(columns).toContain(column);
    }
  });
});

describe('the code step under parallel requests', () => {
  it('counts a burst of guesses before checking any, so at most five get through', async () => {
    const cookie = await signUp();
    const { secret } = await enable(cookie);
    const token = await passwordStep();
    const right = codeFor(secret);
    const wrong = right === '000000' ? '111111' : '000000';

    const results = await Promise.all(
      Array.from({ length: 30 }, () =>
        Promise.resolve(codeStep(token, wrong)).then((res) => res.status)
      )
    );

    // Only the first five reach the code check; the rest are turned away unchecked,
    // as rate limited (429) or with the token already burned (401).
    expect(results.filter((status) => status === 403).length).toBeLessThanOrEqual(5);
    expect(
      results.filter((status) => status === 429 || status === 401).length
    ).toBeGreaterThanOrEqual(25);
    expect(results).not.toContain(200);
    // The token is burned, so even the right code now needs the password again.
    expect((await codeStep(token, right)).status).not.toBe(200);
  });

  it('lets one code sign in only once, even when sent twice at the same moment', async () => {
    const cookie = await signUp();
    const { secret } = await enable(cookie);
    const [first, second] = await Promise.all([passwordStep(), passwordStep()]);
    const code = codeFor(secret);

    const statuses = await Promise.all([codeStep(first, code), codeStep(second, code)]).then(
      (responses) => responses.map((res) => res.status).sort()
    );
    expect(statuses).toEqual([200, 403]);
  });
});

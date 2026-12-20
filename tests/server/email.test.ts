import { describe, it, expect, vi, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { emailSettings, memberships, users } from '../../server/db/schema';
import { hashPassword } from '../../server/auth/password';
import { createSecretBox } from '../../server/auth/secretBox';
import { createMailService } from '../../server/email/mail';
import { securityNotice, sendSecurityNotice } from '../../server/email/notices';
import { PASSWORD, SMTP_FORM, buildMailWorld, cookieFrom, settle } from './mailHarness';

/** Email settings: who may change them, what leaves the server, and the notices they enable. */

afterEach(() => {
  vi.restoreAllMocks();
});

const me = async (world: Awaited<ReturnType<typeof buildMailWorld>>, cookie: string) =>
  (
    (await (await world.app.request('/api/auth/me', { headers: { cookie } })).json()) as {
      user: { isOperator: boolean };
    }
  ).user;

describe('server operators', () => {
  it('are the first account when ADMIN_EMAILS is empty', async () => {
    const world = await buildMailWorld();
    const first = await world.signUp('first@example.com');
    const second = await world.signUp('second@example.com');

    expect((await me(world, first.cookie)).isOperator).toBe(true);
    expect((await me(world, second.cookie)).isOperator).toBe(false);
    expect(
      (await world.app.request('/api/admin/email', { headers: { cookie: first.cookie } })).status
    ).toBe(200);
    expect(
      (await world.app.request('/api/admin/email', { headers: { cookie: second.cookie } })).status
    ).toBe(403);
  });

  it('are the ADMIN_EMAILS addresses, compared without case, and not the first account', async () => {
    const world = await buildMailWorld({ adminEmails: ['ops@example.com'] });
    // The first account may use a listed address; here it does not.
    const first = await world.signUp('first@example.com');
    await world.db.insert(users).values({
      id: 'ops',
      email: 'ops@example.com',
      name: 'Ops',
      passwordHash: await hashPassword(PASSWORD),
    });
    const signedIn = await world.json('/api/auth/login', 'POST', {
      email: 'OPS@example.com',
      password: PASSWORD,
    });
    const ops = { cookie: cookieFrom(signedIn) };

    expect((await me(world, first.cookie)).isOperator).toBe(false);
    expect((await me(world, ops.cookie)).isOperator).toBe(true);
    expect(
      (await world.app.request('/api/admin/email', { headers: { cookie: first.cookie } })).status
    ).toBe(403);
  });

  it('cannot be claimed by signing up with an ADMIN_EMAILS address after the first account', async () => {
    const world = await buildMailWorld({ adminEmails: ['ops@example.com'] });
    await world.signUp('first@example.com');

    const res = await world.json('/api/auth/signup', 'POST', {
      email: 'Ops@Example.com',
      name: 'Not the operator',
      password: PASSWORD,
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'That email address is already registered.' });
  });

  it('lets the very first account use an ADMIN_EMAILS address', async () => {
    const world = await buildMailWorld({ adminEmails: ['ops@example.com'] });
    const ops = await world.signUp('ops@example.com');
    expect((await me(world, ops.cookie)).isOperator).toBe(true);
  });

  it('are nobody after the first account deletes itself, until ADMIN_EMAILS is set', async () => {
    const world = await buildMailWorld();
    const first = await world.signUp('first@example.com');
    const second = await world.signUp('second@example.com');

    const deleted = await world.json(
      '/api/auth/me',
      'DELETE',
      { password: PASSWORD },
      first.cookie
    );
    expect(deleted.status).toBe(200);

    expect((await me(world, second.cookie)).isOperator).toBe(false);
    expect(
      (await world.app.request('/api/admin/email', { headers: { cookie: second.cookie } })).status
    ).toBe(403);
  });

  it('never include a property admin who is not an operator', async () => {
    const world = await buildMailWorld();
    const owner = await world.signUp('owner@example.com');
    const admin = await world.signUp('admin@example.com');
    const created = await world.json(
      '/api/orgs',
      'POST',
      { name: 'Hall', type: 'home' },
      owner.cookie
    );
    const orgId = ((await created.json()) as { organization: { id: string } }).organization.id;
    await world.db
      .insert(memberships)
      .values({ id: 'm-admin', userId: admin.id, organizationId: orgId, role: 'ADMIN' });

    const put = await world.json(
      '/api/admin/email',
      'PUT',
      { ...SMTP_FORM, currentPassword: PASSWORD },
      admin.cookie
    );
    expect(put.status).toBe(403);
    const test = await world.json(
      '/api/admin/email/test',
      'POST',
      { currentPassword: PASSWORD },
      admin.cookie
    );
    expect(test.status).toBe(403);
  });

  it('refuses anyone signed out with 401', async () => {
    const world = await buildMailWorld();
    expect((await world.app.request('/api/admin/email')).status).toBe(401);
  });
});

describe('email settings', () => {
  it('starts empty', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    const res = await world.app.request('/api/admin/email', { headers: { cookie } });
    expect(await res.json()).toEqual({ settings: null });
  });

  it('never returns the password, and stores it sealed', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);

    const res = await world.app.request('/api/admin/email', { headers: { cookie } });
    const text = await res.text();
    expect(text).not.toContain(SMTP_FORM.password);
    expect(text).not.toContain('passwordSealed');
    expect(JSON.parse(text)).toMatchObject({
      settings: {
        provider: 'custom',
        host: 'smtp.example.com',
        port: 587,
        secure: false,
        username: 'mailer@example.com',
        fromAddress: 'brassworth@example.com',
        fromName: 'Brassworth',
        hasPassword: true,
      },
    });

    const [row] = await world.db.select().from(emailSettings);
    expect(row?.passwordSealed).toBeTruthy();
    expect(row?.passwordSealed).not.toContain(SMTP_FORM.password);
  });

  it('keeps the stored password when saved with an empty one', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);

    const res = await world.json(
      '/api/admin/email',
      'PUT',
      { ...SMTP_FORM, host: 'smtp2.example.com', password: '', currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(200);
    await world.json('/api/admin/email/test', 'POST', { currentPassword: PASSWORD }, cookie);

    expect(world.sent).toHaveLength(1);
    expect(world.sent[0]?.config).toMatchObject({
      host: 'smtp2.example.com',
      password: SMTP_FORM.password,
    });
  });

  it('replaces the stored password when a new one is given', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);
    await world.json(
      '/api/admin/email',
      'PUT',
      { ...SMTP_FORM, password: 'a-new-secret', currentPassword: PASSWORD },
      cookie
    );
    await world.json('/api/admin/email/test', 'POST', { currentPassword: PASSWORD }, cookie);
    expect(world.sent[0]?.config.password).toBe('a-new-secret');
  });

  it('requires the current password to save', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');

    for (const currentPassword of [undefined, 'not my password']) {
      const res = await world.json(
        '/api/admin/email',
        'PUT',
        { ...SMTP_FORM, currentPassword },
        cookie
      );
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'Your password is incorrect.' });
    }
    expect(await world.db.select().from(emailSettings)).toEqual([]);
  });

  it('rate-limits wrong passwords', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    for (let i = 0; i < 5; i++) {
      await world.json(
        '/api/admin/email/test',
        'POST',
        { currentPassword: 'wrong guess!' },
        cookie
      );
    }
    const res = await world.json(
      '/api/admin/email/test',
      'POST',
      { currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(429);
  });

  it.each([
    ['a host with a path', { host: 'smtp.example.com/evil' }],
    ['a host with a space', { host: 'smtp example.com' }],
    ['port 0', { port: 0 }],
    ['port 65536', { port: 65536 }],
    ['a from address that is not one', { fromAddress: 'nobody' }],
    ['a from name with a line break', { fromName: 'Brass\r\nBcc: x@example.com' }],
    ['an unknown provider shape', { provider: 'Not A Provider!' }],
  ])('refuses %s', async (_label, patch) => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    const res = await world.json(
      '/api/admin/email',
      'PUT',
      { ...SMTP_FORM, ...patch, currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(400);
  });
});

describe('test email', () => {
  it('goes to the operator, from the saved address', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);

    const res = await world.json(
      '/api/admin/email/test',
      'POST',
      { currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sentTo: 'ops@example.com' });
    expect(world.sent[0]?.message).toMatchObject({
      to: 'ops@example.com',
      subject: 'Brassworth test email',
    });
    expect(world.sent[0]?.config).toMatchObject({
      fromAddress: 'brassworth@example.com',
      fromName: 'Brassworth',
      username: 'mailer@example.com',
    });
  });

  it('asks for settings first when there are none', async () => {
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    const res = await world.json(
      '/api/admin/email/test',
      'POST',
      { currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(400);
  });

  it('reports a connection failure generically and logs the detail server-side', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);
    world.failSends();

    const res = await world.json(
      '/api/admin/email/test',
      'POST',
      { currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(502);
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({
      error: 'Could not connect to the mail server. Check the host, port and security settings.',
    });
    expect(body).not.toContain('ECONNREFUSED');
    expect(String(warn.mock.calls[0])).toContain('ECONNREFUSED');
    expect(String(warn.mock.calls)).not.toContain(SMTP_FORM.password);
  });
});

describe('security notices', () => {
  it('are sent when a password is changed', async () => {
    const world = await buildMailWorld({ publicUrl: 'https://inventory.example.com' });
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);

    const res = await world.json(
      '/api/auth/password',
      'POST',
      { currentPassword: PASSWORD, newPassword: 'a brand new long password' },
      cookie
    );
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(world.sent).toHaveLength(1));
    expect(world.sent[0]?.message.to).toBe('ops@example.com');
    expect(world.sent[0]?.message.subject).toBe('Your Brassworth password was changed');
    expect(world.sent[0]?.message.text).toContain('https://inventory.example.com');
  });

  it('do not fail the password change when the mail server is down', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);
    world.failSends();

    const res = await world.json(
      '/api/auth/password',
      'POST',
      { currentPassword: PASSWORD, newPassword: 'a brand new long password' },
      cookie
    );
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(String(warn.mock.calls[0])).toContain('password-changed');
  });

  it('are skipped silently when email is not configured', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    const res = await world.json(
      '/api/auth/password',
      'POST',
      { currentPassword: PASSWORD, newPassword: 'a brand new long password' },
      cookie
    );
    expect(res.status).toBe(200);
    await settle();
    expect(world.sent).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('have copy for every kind, naming the person', () => {
    const to = { email: 'a@example.com', name: 'Ada' };
    const subjects = (['password-changed', 'mfa-enabled', 'mfa-disabled'] as const).map((kind) => {
      const message = securityNotice(kind, to, null);
      expect(message.to).toBe('a@example.com');
      expect(message.text).toContain('Hello Ada,');
      expect(message.text).not.toContain(' at ');
      return message.subject;
    });
    expect(new Set(subjects).size).toBe(3);
  });

  it('sendSecurityNotice swallows a settings key that no longer opens', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const world = await buildMailWorld();
    const { cookie } = await world.signUp('ops@example.com');
    await world.configureEmail(cookie);
    // The settings were sealed with another key, as after losing secret.key.
    const mail = createMailService(world.db, createSecretBox(Buffer.alloc(32, 7)), () => ({
      send: async () => undefined,
    }));

    await expect(
      sendSecurityNotice(mail, 'mfa-enabled', { email: 'ops@example.com', name: 'Ops' }, null)
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    const [row] = await world.db.select().from(emailSettings).where(eq(emailSettings.id, 1));
    expect(String(warn.mock.calls[0])).not.toContain(row?.passwordSealed ?? '');
  });
});

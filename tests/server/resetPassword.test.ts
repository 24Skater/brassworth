import { describe, it, expect, beforeEach } from 'vitest';
import { createApp } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import { users } from '../../server/db/schema';
import { resetPassword } from '../../server/auth/resetPassword';

const PASSWORD = 'correct horse battery staple';
let db: Database;
let app: ReturnType<typeof createApp>;

const post = (path: string, body: unknown) =>
  app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

beforeEach(async () => {
  const created = createDatabase(':memory:');
  await migrate(created.client);
  db = created.db;
  app = createApp({ db });
});

describe('operator password reset', () => {
  it('sets a temporary password that signs in, retires the old one, and ends every session', async () => {
    const signup = await post('/api/auth/signup', {
      email: 'locked@example.com',
      name: 'Locked Out',
      password: PASSWORD,
    });
    const oldCookie = cookieOf(signup);

    const outcome = await resetPassword(db, '  Locked@Example.com ');

    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    expect(outcome.temporaryPassword.length).toBeGreaterThanOrEqual(16);
    expect(
      (await post('/api/auth/login', { email: 'locked@example.com', password: PASSWORD })).status
    ).toBe(401);
    expect(
      (
        await post('/api/auth/login', {
          email: 'locked@example.com',
          password: outcome.temporaryPassword,
        })
      ).status
    ).toBe(200);
    expect((await app.request('/api/auth/me', { headers: { cookie: oldCookie } })).status).toBe(
      401
    );
  });

  it('holds everything but a password change until the temporary password is replaced', async () => {
    await post('/api/auth/signup', { email: 'forced@example.com', name: 'F', password: PASSWORD });
    const outcome = await resetPassword(db, 'forced@example.com');
    if (outcome.status !== 'ok') throw new Error('reset failed');
    const temporary = outcome.temporaryPassword;

    const login = await post('/api/auth/login', {
      email: 'forced@example.com',
      password: temporary,
    });
    expect(
      ((await login.json()) as { user: { mustChangePassword: boolean } }).user.mustChangePassword
    ).toBe(true);
    const cookie = cookieOf(login);
    const asThem = (path: string, init: RequestInit = {}) =>
      app.request(path, {
        ...init,
        headers: { 'content-type': 'application/json', cookie, ...(init.headers ?? {}) },
      });

    const blocked = await asThem('/api/orgs');
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ code: 'password_change_required' });
    expect((await asThem('/api/auth/me')).status).toBe(200);

    const same = await asThem('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: temporary, newPassword: temporary }),
    });
    expect(same.status).toBe(400);

    const changed = await asThem('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: temporary, newPassword: 'my own long passphrase' }),
    });
    expect(changed.status).toBe(200);
    expect((await asThem('/api/orgs')).status).toBe(200);
    const me = (await (await asThem('/api/auth/me')).json()) as {
      user: { mustChangePassword: boolean };
    };
    expect(me.user.mustChangePassword).toBe(false);
  }, 20_000); // five scrypt hashes: near the 5 s default on a loaded machine

  it('does not hold up an ordinary account', async () => {
    const signup = await post('/api/auth/signup', {
      email: 'free@example.com',
      name: 'F',
      password: PASSWORD,
    });

    expect((await app.request('/api/orgs', { headers: { cookie: cookieOf(signup) } })).status).toBe(
      200
    );
  });

  it('generates a different password every time', async () => {
    await post('/api/auth/signup', { email: 'twice@example.com', name: 'T', password: PASSWORD });

    const first = await resetPassword(db, 'twice@example.com');
    const second = await resetPassword(db, 'twice@example.com');

    expect(first.status === 'ok' && second.status === 'ok').toBe(true);
    if (first.status === 'ok' && second.status === 'ok') {
      expect(first.temporaryPassword).not.toBe(second.temporaryPassword);
    }
  });

  it('says so when no account uses the address', async () => {
    expect(await resetPassword(db, 'nobody@example.com')).toEqual({ status: 'not-found' });
  });

  it('refuses an identity-provider account rather than giving it a password', async () => {
    await db.insert(users).values({
      id: 'sso-user',
      email: 'sso@example.com',
      name: 'SSO',
      passwordHash: null,
    });

    expect(await resetPassword(db, 'sso@example.com')).toEqual({ status: 'sso-only' });
  });
});

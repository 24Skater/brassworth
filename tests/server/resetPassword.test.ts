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

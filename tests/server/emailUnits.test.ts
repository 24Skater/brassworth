import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createDatabase, migrate } from '../../server/db';
import { users } from '../../server/db/schema';
import { isOperator } from '../../server/auth/operator';
import { describeMailError } from '../../server/email/notices';

/** The pieces under the email routes: the SMTP transport, operator resolution and the tables. */

const transport = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock('nodemailer', () => ({
  default: { createTransport: transport.createTransport },
}));

const CONFIG = {
  host: 'smtp.example.com',
  port: 587,
  secure: false,
  username: 'mailer',
  password: 'smtp-secret',
  fromAddress: 'brassworth@example.com',
  fromName: 'Brassworth',
};

describe('createSmtpMailer', () => {
  beforeEach(() => {
    transport.sendMail.mockReset().mockResolvedValue({});
    transport.createTransport.mockReset().mockReturnValue({ sendMail: transport.sendMail });
  });

  it('connects with short timeouts, so a black-holed host cannot hang a request', async () => {
    const { createSmtpMailer } = await import('../../server/email/mail');
    createSmtpMailer(CONFIG);

    expect(transport.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: { user: 'mailer', pass: 'smtp-secret' },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
  });

  it('sends no credentials when there is no username', async () => {
    const { createSmtpMailer } = await import('../../server/email/mail');
    createSmtpMailer({ ...CONFIG, username: '', password: '' });
    expect(transport.createTransport.mock.calls[0]?.[0]).toMatchObject({ auth: undefined });
  });

  it('sends from the configured name and address', async () => {
    const { createSmtpMailer } = await import('../../server/email/mail');
    await createSmtpMailer(CONFIG).send({ to: 'a@example.com', subject: 'Hi', text: 'Body' });

    expect(transport.sendMail).toHaveBeenCalledWith({
      from: { name: 'Brassworth', address: 'brassworth@example.com' },
      to: 'a@example.com',
      subject: 'Hi',
      text: 'Body',
    });
  });

  it('passes a refusal from the server up to the caller', async () => {
    transport.sendMail.mockRejectedValue(new Error('535 Authentication failed'));
    const { createSmtpMailer } = await import('../../server/email/mail');
    await expect(
      createSmtpMailer(CONFIG).send({ to: 'a@example.com', subject: 'Hi', text: 'Body' })
    ).rejects.toThrow('535');
  });
});

describe('describeMailError', () => {
  it('keeps the code and message and nothing else', () => {
    const error = Object.assign(new Error('Greeting never received'), {
      code: 'ETIMEDOUT',
      response: 'secret conversation',
    });
    expect(describeMailError(error)).toBe('ETIMEDOUT: Greeting never received');
    expect(describeMailError(new Error('plain'))).toBe('plain');
    expect(describeMailError('a string')).toBe('unknown error');
  });
});

describe('isOperator', () => {
  async function withUsers(...emails: string[]) {
    const { db, client } = createDatabase(':memory:');
    await migrate(client);
    // Same second for everyone, so only insert order can decide who was first.
    for (const [index, email] of emails.entries()) {
      await db.insert(users).values({
        id: `u${index}`,
        email,
        name: email,
        createdAt: '2026-01-01 00:00:00',
      });
    }
    return db;
  }

  it('picks the first account inserted when creation times tie', async () => {
    const db = await withUsers('first@example.com', 'second@example.com', 'third@example.com');
    expect(await isOperator(db, [], { id: 'u0', email: 'first@example.com' })).toBe(true);
    expect(await isOperator(db, [], { id: 'u1', email: 'second@example.com' })).toBe(false);
  });

  it('picks the oldest account, whatever the insert order', async () => {
    const db = await withUsers('later@example.com');
    await db.insert(users).values({
      id: 'old',
      email: 'old@example.com',
      name: 'Old',
      createdAt: '2025-01-01 00:00:00',
    });
    expect(await isOperator(db, [], { id: 'old', email: 'old@example.com' })).toBe(true);
    expect(await isOperator(db, [], { id: 'u0', email: 'later@example.com' })).toBe(false);
  });

  it('matches ADMIN_EMAILS without regard to case, and ignores who was first', async () => {
    const db = await withUsers('first@example.com', 'Ops@Example.com');
    const admins = ['OPS@example.com', 'other@example.com'];
    expect(await isOperator(db, admins, { id: 'u1', email: 'Ops@Example.com' })).toBe(true);
    expect(await isOperator(db, admins, { id: 'u0', email: 'first@example.com' })).toBe(false);
  });

  it('is nobody on an empty server', async () => {
    const db = await withUsers();
    expect(await isOperator(db, [], { id: 'ghost', email: 'ghost@example.com' })).toBe(false);
  });
});

describe('migrate', () => {
  it('creates the email tables and can run again on an existing database', async () => {
    const { client } = createDatabase(':memory:');
    await migrate(client);
    await migrate(client);

    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('email_settings', 'password_reset_tokens')"
    );
    expect(tables.rows.map((row) => row.name).sort()).toEqual([
      'email_settings',
      'password_reset_tokens',
    ]);
  });

  it('deletes a user’s reset tokens with the user', async () => {
    const { client } = createDatabase(':memory:');
    await migrate(client);
    await client.execute("INSERT INTO users (id, email, name) VALUES ('u', 'u@example.com', 'U')");
    await client.execute(
      "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ('t', 'u', 'h', '2999-01-01')"
    );
    await client.execute("DELETE FROM users WHERE id = 'u'");
    const left = await client.execute('SELECT COUNT(*) AS n FROM password_reset_tokens');
    expect(Number(left.rows[0]?.n)).toBe(0);
  });

  it('refuses two tokens with the same hash', async () => {
    const { client } = createDatabase(':memory:');
    await migrate(client);
    await client.execute("INSERT INTO users (id, email, name) VALUES ('u', 'u@example.com', 'U')");
    const insert = (id: string) =>
      client.execute(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ('${id}', 'u', 'same', '2999-01-01')`
      );
    await insert('a');
    await expect(insert('b')).rejects.toThrow();
  });
});

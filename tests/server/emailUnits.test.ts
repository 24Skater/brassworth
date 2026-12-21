import { describe, it, expect, vi, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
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
  async function withUsers(...people: { email: string; isOperator?: boolean }[]) {
    const { db, client } = createDatabase(':memory:');
    await migrate(client);
    for (const [index, person] of people.entries()) {
      await db.insert(users).values({
        id: `u${index}`,
        email: person.email,
        name: person.email,
        isOperator: person.isOperator ?? false,
      });
    }
    return { db, client };
  }

  it('is the flagged account when ADMIN_EMAILS is empty', async () => {
    const { db } = await withUsers(
      { email: 'first@example.com', isOperator: true },
      { email: 'second@example.com' }
    );
    expect(await isOperator(db, [], { id: 'u0', email: 'first@example.com' })).toBe(true);
    expect(await isOperator(db, [], { id: 'u1', email: 'second@example.com' })).toBe(false);
  });

  it('is nobody once the flagged account is gone, rather than the next oldest', async () => {
    const { db } = await withUsers({ email: 'next@example.com' });
    expect(await isOperator(db, [], { id: 'u0', email: 'next@example.com' })).toBe(false);
  });

  it('matches ADMIN_EMAILS without regard to case, and ignores the flag', async () => {
    const { db } = await withUsers(
      { email: 'first@example.com', isOperator: true },
      { email: 'Ops@Example.com' }
    );
    const admins = ['OPS@example.com', 'other@example.com'];
    expect(await isOperator(db, admins, { id: 'u1', email: 'Ops@Example.com' })).toBe(true);
    expect(await isOperator(db, admins, { id: 'u0', email: 'first@example.com' })).toBe(false);
  });

  it('is nobody on an empty server', async () => {
    const { db } = await withUsers();
    expect(await isOperator(db, [], { id: 'ghost', email: 'ghost@example.com' })).toBe(false);
  });

  it('flags the oldest account when an existing server gains the column', async () => {
    const { db, client } = await withUsers();
    await client.execute('ALTER TABLE users DROP COLUMN is_operator');
    // Same second for two of them, so insert order has to break the tie.
    for (const [id, createdAt] of [
      ['tie-a', '2026-01-01 00:00:00'],
      ['tie-b', '2026-01-01 00:00:00'],
      ['old', '2025-01-01 00:00:00'],
    ]) {
      await client.execute({
        sql: 'INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)',
        args: [id!, `${id}@example.com`, id!, createdAt!],
      });
    }

    await migrate(client);
    await migrate(client);

    const flagged = await db.select({ id: users.id }).from(users).where(eq(users.isOperator, true));
    expect(flagged).toEqual([{ id: 'old' }]);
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

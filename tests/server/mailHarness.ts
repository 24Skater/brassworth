import { expect } from 'vitest';
import { createApp, type AppOptions } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import type { MailMessage, SmtpConfig } from '../../server/email/mail';

/** createApp on an in-memory database, with a mailer that records instead of sending. */

export const PASSWORD = 'correct horse battery staple';
export const JSON_HEADERS = { 'content-type': 'application/json' };

export const SMTP_FORM = {
  provider: 'custom',
  host: 'smtp.example.com',
  port: 587,
  secure: false,
  username: 'mailer@example.com',
  password: 'smtp-secret-password',
  fromAddress: 'brassworth@example.com',
  fromName: 'Brassworth',
};

export interface Sent {
  config: SmtpConfig;
  message: MailMessage;
}

export interface MailWorld {
  app: ReturnType<typeof createApp>;
  db: Database;
  sent: Sent[];
  /** Make the next sends throw, as an unreachable mail server would. */
  failSends: (error?: Error) => void;
  signUp: (email: string) => Promise<{ cookie: string; id: string }>;
  json: (path: string, method: string, body: unknown, cookie?: string) => Promise<Response>;
  configureEmail: (cookie: string) => Promise<void>;
}

export const cookieFrom = (res: Response): string =>
  (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

/** Fire-and-forget sends finish on a later tick; give them one. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

export async function buildMailWorld(options: Partial<AppOptions> = {}): Promise<MailWorld> {
  const { db, client } = createDatabase(':memory:');
  await migrate(client);
  const sent: Sent[] = [];
  let failure: Error | null = null;

  const app = createApp({
    db,
    createMailer: (config) => ({
      async send(message) {
        if (failure) throw failure;
        sent.push({ config, message });
      },
    }),
    ...options,
  });

  const json = async (path: string, method: string, body: unknown, cookie?: string) =>
    app.request(path, {
      method,
      headers: cookie ? { ...JSON_HEADERS, cookie } : JSON_HEADERS,
      body: JSON.stringify(body),
    });

  const signUp = async (email: string) => {
    const res = await json('/api/auth/signup', 'POST', { email, name: email, password: PASSWORD });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { user: { id: string } };
    return { cookie: cookieFrom(res), id: body.user.id };
  };

  const configureEmail = async (cookie: string) => {
    const res = await json(
      '/api/admin/email',
      'PUT',
      { ...SMTP_FORM, currentPassword: PASSWORD },
      cookie
    );
    expect(res.status).toBe(200);
  };

  return {
    app,
    db,
    sent,
    failSends: (
      error = Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:25'), {
        code: 'ESOCKET',
      })
    ) => {
      failure = error;
    },
    signUp,
    json,
    configureEmail,
  };
}

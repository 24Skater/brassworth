import nodemailer from 'nodemailer';
import { eq } from 'drizzle-orm';
import type { Database } from '../db';
import type { SecretBox } from '../auth/secretBox';
import { emailSettings } from '../db/schema';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Builds the transport for a config. Tests pass their own so nothing touches the network. */
export type CreateMailer = (config: SmtpConfig) => Mailer;

const TIMEOUT_MS = 10_000;

export const createSmtpMailer: CreateMailer = (config) => {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.username ? { user: config.username, pass: config.password } : undefined,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  return {
    async send(message) {
      await transport.sendMail({
        from: { name: config.fromName, address: config.fromAddress },
        ...message,
      });
    },
  };
};

export interface MailService {
  configured(): Promise<boolean>;
  /** Throws when email is not configured or the server refuses the message. */
  send(message: MailMessage): Promise<void>;
}

export function createMailService(
  db: Database,
  secretBox: SecretBox,
  createMailer: CreateMailer
): MailService {
  const loadConfig = async (): Promise<SmtpConfig | null> => {
    const [row] = await db.select().from(emailSettings).where(eq(emailSettings.id, 1)).limit(1);
    if (!row) return null;
    return {
      host: row.host,
      port: row.port,
      secure: row.secure,
      username: row.username,
      password: row.passwordSealed ? secretBox.open(row.passwordSealed) : '',
      fromAddress: row.fromAddress,
      fromName: row.fromName,
    };
  };

  return {
    async configured() {
      const [row] = await db
        .select({ id: emailSettings.id })
        .from(emailSettings)
        .where(eq(emailSettings.id, 1))
        .limit(1);
      return Boolean(row);
    },
    async send(message) {
      const config = await loadConfig();
      if (!config) throw new Error('Email is not configured.');
      await createMailer(config).send(message);
    },
  };
}

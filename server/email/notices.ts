import type { MailMessage, MailService } from './mail';

export type SecurityNoticeKind = 'password-changed' | 'mfa-enabled' | 'mfa-disabled';

const COPY: Record<SecurityNoticeKind, { subject: string; happened: string }> = {
  'password-changed': {
    subject: 'Your Brassworth password was changed',
    happened: 'The password for your Brassworth account was just changed.',
  },
  'mfa-enabled': {
    subject: 'Two-step sign-in is now on for your Brassworth account',
    happened: 'An authenticator app was just added to your Brassworth account.',
  },
  'mfa-disabled': {
    subject: 'Two-step sign-in was turned off for your Brassworth account',
    happened: 'The authenticator app was just removed from your Brassworth account.',
  },
};

export interface NoticeRecipient {
  email: string;
  name: string;
}

export function securityNotice(
  kind: SecurityNoticeKind,
  to: NoticeRecipient,
  publicUrl: string | null
): MailMessage {
  const { subject, happened } = COPY[kind];
  const where = publicUrl ? ` at ${publicUrl}` : '';
  return {
    to: to.email,
    subject,
    text: [
      `Hello ${to.name},`,
      '',
      happened,
      '',
      'If this was you, there is nothing to do.',
      `If it was not, sign in${where} and change your password now, or ask the person who runs your Brassworth server for help.`,
    ].join('\n'),
  };
}

/**
 * Tell someone about a change to their account's security. Never throws: a
 * mail server being down must not undo or fail the change itself. Skipped
 * silently when email is not configured.
 */
export async function sendSecurityNotice(
  mail: MailService,
  kind: SecurityNoticeKind,
  to: NoticeRecipient,
  publicUrl: string | null
): Promise<void> {
  try {
    if (!(await mail.configured())) return;
    await mail.send(securityNotice(kind, to, publicUrl));
  } catch (error) {
    // The message only: transport errors can echo the SMTP conversation.
    console.warn(`Could not send the ${kind} notice:`, describeMailError(error));
  }
}

/** A short reason for server logs, without credentials or message bodies. */
export function describeMailError(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? `${code}: ${error.message}` : error.message;
}

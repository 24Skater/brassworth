import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db';
import { sessions, users } from '../db/schema';
import { hashPassword } from './password';

export type ResetOutcome =
  | { status: 'ok'; email: string; temporaryPassword: string }
  | { status: 'not-found' }
  | { status: 'sso-only' };

/**
 * Operator password reset, for someone locked out of a server install.
 *
 * Run from a shell on the server, never over HTTP: whoever can run it already
 * owns the database file, so it adds no new trust. The password is generated
 * here rather than passed in, which keeps it out of shell history.
 */
export async function resetPassword(db: Database, rawEmail: string): Promise<ResetOutcome> {
  const email = rawEmail.trim().toLowerCase();
  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) return { status: 'not-found' };
  // Giving an identity-provider account a password would quietly open a second way in.
  if (!user.passwordHash) return { status: 'sso-only' };

  // 18 random bytes is 144 bits, 24 characters: well past the 12-character minimum.
  const temporaryPassword = randomBytes(18).toString('base64url');
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true })
    .where(eq(users.id, user.id));
  // Whoever had the account before the reset is signed out everywhere.
  await db.delete(sessions).where(eq(sessions.userId, user.id));

  return { status: 'ok', email, temporaryPassword };
}

import { eq } from 'drizzle-orm';
import type { Database } from '../db';
import { sessions, users } from '../db/schema';
import { clearMfa } from './mfa';

export type ResetMfaOutcome =
  | { status: 'ok'; email: string }
  | { status: 'not-found' }
  | { status: 'not-enabled' };

/**
 * Operator reset of two-step sign-in, for someone who lost their phone and
 * their backup codes.
 *
 * Run from a shell on the server, never over HTTP, for the same reason as
 * resetPassword: whoever can run it already owns the database file.
 */
export async function resetMfa(db: Database, rawEmail: string): Promise<ResetMfaOutcome> {
  const email = rawEmail.trim().toLowerCase();
  const [user] = await db
    .select({ id: users.id, mfaSecretSealed: users.mfaSecretSealed })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) return { status: 'not-found' };
  if (!user.mfaSecretSealed) return { status: 'not-enabled' };

  await clearMfa(db, user.id);
  // Whoever may hold sessions from the lost phone is signed out everywhere.
  await db.delete(sessions).where(eq(sessions.userId, user.id));

  return { status: 'ok', email };
}

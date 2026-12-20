import { eq } from 'drizzle-orm';
import type { Database } from '../db';
import { users } from '../db/schema';

/**
 * Server operators configure the server itself (email today). They are the
 * addresses in ADMIN_EMAILS, or, when that is empty, the account that was
 * created first, flagged when it was made. Deleting that account leaves no
 * operator rather than promoting the next one; set ADMIN_EMAILS then. Being an
 * admin of a property never makes someone an operator.
 */
export async function isOperator(
  db: Database,
  adminEmails: readonly string[],
  user: { id: string; email: string }
): Promise<boolean> {
  if (adminEmails.length > 0) return isAdminEmail(adminEmails, user.email);
  const [row] = await db
    .select({ isOperator: users.isOperator })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  return row?.isOperator === true;
}

export function isAdminEmail(adminEmails: readonly string[], email: string): boolean {
  return adminEmails.some((admin) => admin.toLowerCase() === email.toLowerCase());
}

export async function noAccountsYet(db: Database): Promise<boolean> {
  const [anyone] = await db.select({ id: users.id }).from(users).limit(1);
  return !anyone;
}

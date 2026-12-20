import { asc, sql } from 'drizzle-orm';
import type { Database } from '../db';
import { users } from '../db/schema';

/**
 * Server operators configure the server itself (email today). They are the
 * addresses in ADMIN_EMAILS, or, when that is empty, whoever created the first
 * account. Being an admin of a property never makes someone an operator.
 */
export async function isOperator(
  db: Database,
  adminEmails: readonly string[],
  user: { id: string; email: string }
): Promise<boolean> {
  if (adminEmails.length > 0) {
    return adminEmails.some((email) => email.toLowerCase() === user.email.toLowerCase());
  }
  // created_at has one-second resolution; rowid breaks the tie by insert order.
  const [first] = await db
    .select({ id: users.id })
    .from(users)
    .orderBy(asc(users.createdAt), sql`rowid`)
    .limit(1);
  return first?.id === user.id;
}

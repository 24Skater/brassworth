import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { Database } from '../db';
import { mfaBackupCodes, users } from '../db/schema';
import type { SecretBox } from './secretBox';
import { verifyTotp } from './totp';

/** Two-step sign-in state kept per account: the secret, its replay guard and backup codes. */

export const BACKUP_CODE_COUNT = 10;
const BACKUP_CODE_LENGTH = 10;
// 32 symbols with no 0/O or 1/I, so a code read off paper is not mistyped; 32 divides 256, so no bias.
const BACKUP_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const chars = [...randomBytes(BACKUP_CODE_LENGTH)].map((b) => BACKUP_ALPHABET[b & 31]);
    return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
  });
}

/** Codes are 50 random bits, not human-chosen secrets, so a plain SHA-256 is enough. */
export function hashBackupCode(code: string): string {
  const normalised = code.replace(/[\s-]/g, '').toUpperCase();
  return createHash('sha256').update(normalised).digest('hex');
}

/** Replace every backup code the account has with ten new ones, returned once. */
export async function replaceBackupCodes(db: Database, userId: string): Promise<string[]> {
  const codes = generateBackupCodes();
  await db.delete(mfaBackupCodes).where(eq(mfaBackupCodes.userId, userId));
  await db
    .insert(mfaBackupCodes)
    .values(codes.map((code) => ({ id: randomUUID(), userId, codeHash: hashBackupCode(code) })));
  return codes;
}

/** Turn two-step sign-in off and forget its secret and backup codes. */
export async function clearMfa(db: Database, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ mfaSecretSealed: null, mfaPendingSealed: null, mfaEnabledAt: null, mfaLastStep: null })
    .where(eq(users.id, userId));
  await db.delete(mfaBackupCodes).where(eq(mfaBackupCodes.userId, userId));
}

export interface MfaUser {
  id: string;
  mfaSecretSealed: string | null;
  mfaLastStep: number | null;
}

/**
 * Check an authenticator code or an unused backup code, and spend it.
 *
 * Six digits are tried as a TOTP code; anything else as a backup code.
 */
export async function verifySecondFactor(
  db: Database,
  secretBox: SecretBox,
  user: MfaUser,
  rawCode: string,
  nowMs: number
): Promise<boolean> {
  if (!user.mfaSecretSealed) return false;
  const code = rawCode.replace(/\s/g, '');

  if (/^\d{6}$/.test(code)) {
    const step = verifyTotp(secretBox.open(user.mfaSecretSealed), code, nowMs, user.mfaLastStep);
    if (step === null) return false;
    // Claim the step atomically: two requests racing with one code cannot both win.
    const claimed = await db
      .update(users)
      .set({ mfaLastStep: step })
      .where(and(eq(users.id, user.id), or(isNull(users.mfaLastStep), lt(users.mfaLastStep, step))))
      .returning({ id: users.id });
    return claimed.length > 0;
  }

  // The used_at IS NULL guard makes spending atomic: two requests racing with one code cannot both win.
  const spent = await db
    .update(mfaBackupCodes)
    .set({ usedAt: new Date(nowMs).toISOString() })
    .where(
      and(
        eq(mfaBackupCodes.userId, user.id),
        eq(mfaBackupCodes.codeHash, hashBackupCode(code)),
        isNull(mfaBackupCodes.usedAt)
      )
    )
    .returning({ id: mfaBackupCodes.id });
  return spent.length > 0;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * Proof that a password was right, waiting for the second step.
 *
 * Grants nothing but a try at POST /api/auth/login/mfa. Held in memory: a
 * restart only means typing the password again.
 *
 * shortcut: per-process memory like RateLimiter; move to the DB if we ever run more than one instance
 */
export class MfaChallenges {
  private readonly pending = new Map<string, { userId: string; expiresAt: number }>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxEntries = 10_000
  ) {}

  issue(userId: string): string {
    this.sweep();
    const token = randomBytes(32).toString('base64url');
    this.pending.set(token, { userId, expiresAt: this.now() + CHALLENGE_TTL_MS });
    return token;
  }

  /** The account a live token belongs to, or null when it is unknown or expired. */
  userFor(token: string): string | null {
    const entry = this.pending.get(token);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.pending.delete(token);
      return null;
    }
    return entry.userId;
  }

  burn(token: string): void {
    this.pending.delete(token);
  }

  get size(): number {
    return this.pending.size;
  }

  /** Drop expired tokens, then the oldest, so a flood of sign-ins cannot grow the map forever. */
  private sweep(): void {
    if (this.pending.size < this.maxEntries) return;
    const now = this.now();
    for (const [token, entry] of this.pending) {
      if (entry.expiresAt <= now) this.pending.delete(token);
    }
    for (const token of this.pending.keys()) {
      if (this.pending.size < this.maxEntries) break;
      this.pending.delete(token);
    }
  }
}

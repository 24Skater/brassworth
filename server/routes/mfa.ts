import type { Context, Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db';
import { users } from '../db/schema';
import type { Env } from '../app';
import type { SecretBox } from '../auth/secretBox';
import { verifyPassword } from '../auth/password';
import { MINUTE, RateLimiter } from '../auth/rateLimit';
import { generateTotpSecret, otpauthUrl, verifyTotp } from '../auth/totp';
import { clearMfa, MfaChallenges, replaceBackupCodes, verifySecondFactor } from '../auth/mfa';

type UserRow = typeof users.$inferSelect;
type LogDetails = { userId?: string; email?: string };

export interface MfaRouteDeps {
  db: Database;
  secretBox: SecretBox;
  now: () => number;
  challenges: MfaChallenges;
  /** Shared with password change and account deletion: one budget of password guesses per account. */
  passwordLimiter: RateLimiter;
  clientIp: (c: Context) => string;
  rateLimited: (c: Context, retryAfterMs: number, details: LogDetails) => Response;
  logAuth: (c: Context, event: string, details?: LogDetails) => void;
  /** Start a session exactly as a password-only sign-in does. */
  completeSignIn: (c: Context, user: UserRow) => Promise<Response>;
  /** Emails the account holder; never throws or delays the response. */
  notify: (kind: 'mfa-enabled' | 'mfa-disabled', user: { email: string; name: string }) => void;
}

const code = z.string().trim().min(1).max(32);
const confirmation = z.object({ password: z.string().min(1).max(1024), code });
const secondStep = z.object({ mfaToken: z.string().min(1).max(200), code });

const SSO_ONLY =
  'This account signs in through your identity provider, which handles two-step sign-in.';
const WRONG_CODE = 'That code is not right.';
const RESTART = 'Your sign-in timed out. Enter your password again.';

/**
 * Authenticator-app two-step sign-in: setting it up, turning it off, backup
 * codes, and the code step of signing in. Accounts without a password (single
 * sign-on only) are refused; their identity provider owns their second factor.
 */
export function registerMfaRoutes(app: Hono<Env>, deps: MfaRouteDeps): void {
  const { db, secretBox, now, challenges, passwordLimiter, rateLimited, logAuth, notify } = deps;
  const codeLimiter = new RateLimiter(5, 15 * MINUTE, now);
  const codeIpLimiter = new RateLimiter(20, 15 * MINUTE, now);

  const passwordUser = async (c: Context<Env>): Promise<UserRow | Response> => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Not signed in.' }, 401);
    const [user] = await db.select().from(users).where(eq(users.id, viewer.id)).limit(1);
    if (!user) return c.json({ error: 'Not signed in.' }, 401);
    if (!user.passwordHash) return c.json({ error: SSO_ONLY }, 400);
    return user;
  };

  /** Password check under the same limiter as DELETE /api/auth/me. Cleared only once the code passes too. */
  const passwordRefusal = async (
    c: Context,
    user: UserRow,
    password: string
  ): Promise<Response | null> => {
    const wait = passwordLimiter.retryAfterMs(user.id);
    if (wait > 0) return rateLimited(c, wait, { userId: user.id });
    if (await verifyPassword(password, user.passwordHash!)) return null;
    passwordLimiter.hit(user.id);
    logAuth(c, 'mfa_password_failed', { userId: user.id });
    return c.json({ error: 'Your password is incorrect.' }, 403);
  };

  const wrongCode = (c: Context, user: UserRow) => {
    passwordLimiter.hit(user.id);
    logAuth(c, 'mfa_code_failed', { userId: user.id });
    return c.json({ error: WRONG_CODE }, 403);
  };

  /** Password plus a current code or backup code, for changes to an account that has two-step on. */
  const confirmed = async (c: Context<Env>): Promise<UserRow | Response> => {
    const parsed = confirmation.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Enter your password and a code.' }, 400);
    const user = await passwordUser(c);
    if (user instanceof Response) return user;
    if (!user.mfaSecretSealed) return c.json({ error: 'Two-step sign-in is not on.' }, 400);
    const refusal = await passwordRefusal(c, user, parsed.data.password);
    if (refusal) return refusal;
    if (!(await verifySecondFactor(db, secretBox, user, parsed.data.code, now()))) {
      return wrongCode(c, user);
    }
    passwordLimiter.clear(user.id);
    return user;
  };

  const turnOn = async (c: Context, user: UserRow, sealed: string, step: number) => {
    await db
      .update(users)
      .set({
        mfaSecretSealed: sealed,
        mfaPendingSealed: null,
        mfaEnabledAt: new Date(now()).toISOString(),
        mfaLastStep: step,
      })
      .where(eq(users.id, user.id));
    const backupCodes = await replaceBackupCodes(db, user.id);
    logAuth(c, 'mfa_enabled', { userId: user.id });
    notify('mfa-enabled', user);
    return backupCodes;
  };

  const turnOff = async (c: Context, user: UserRow) => {
    await clearMfa(db, user.id);
    logAuth(c, 'mfa_disabled', { userId: user.id });
    notify('mfa-disabled', user);
  };

  app.post('/api/auth/mfa/setup', async (c) => {
    const user = await passwordUser(c);
    if (user instanceof Response) return user;
    if (user.mfaSecretSealed) return c.json({ error: 'Two-step sign-in is already on.' }, 409);

    const secret = generateTotpSecret();
    await db
      .update(users)
      .set({ mfaPendingSealed: secretBox.seal(secret) })
      .where(eq(users.id, user.id));
    return c.json({ secret, otpauthUrl: otpauthUrl(user.email, secret) });
  });

  app.post('/api/auth/mfa/enable', async (c) => {
    const parsed = confirmation.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Enter your password and the 6-digit code.' }, 400);
    const user = await passwordUser(c);
    if (user instanceof Response) return user;
    if (user.mfaSecretSealed) return c.json({ error: 'Two-step sign-in is already on.' }, 409);
    if (!user.mfaPendingSealed) return c.json({ error: 'Start the setup again.' }, 400);

    const refusal = await passwordRefusal(c, user, parsed.data.password);
    if (refusal) return refusal;
    const secret = secretBox.open(user.mfaPendingSealed);
    const step = verifyTotp(secret, parsed.data.code.replace(/\s/g, ''), now());
    if (step === null) return wrongCode(c, user);
    passwordLimiter.clear(user.id);

    return c.json({ backupCodes: await turnOn(c, user, user.mfaPendingSealed, step) });
  });

  app.post('/api/auth/mfa/disable', async (c) => {
    const user = await confirmed(c);
    if (user instanceof Response) return user;
    await turnOff(c, user);
    return c.json({ ok: true });
  });

  app.post('/api/auth/mfa/backup-codes', async (c) => {
    const user = await confirmed(c);
    if (user instanceof Response) return user;
    logAuth(c, 'mfa_backup_codes_replaced', { userId: user.id });
    return c.json({ backupCodes: await replaceBackupCodes(db, user.id) });
  });

  // 401 and 429 mean the token is gone and the password step starts over; 403 means try another code.
  app.post('/api/auth/login/mfa', async (c) => {
    const parsed = secondStep.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json({ error: 'Enter the code from your authenticator app.' }, 400);
    const { mfaToken } = parsed.data;

    const userId = challenges.userFor(mfaToken);
    if (!userId) return c.json({ error: RESTART, code: 'mfa_restart' }, 401);

    const ip = deps.clientIp(c);
    const wait = Math.max(codeLimiter.retryAfterMs(userId), codeIpLimiter.retryAfterMs(ip));
    if (wait > 0) {
      challenges.burn(mfaToken);
      return rateLimited(c, wait, { userId });
    }
    // Counted before any await, so a burst of parallel guesses cannot all pass the check above.
    codeLimiter.hit(userId);
    codeIpLimiter.hit(ip);

    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    // Deleted, or two-step reset by the operator, since the password step.
    if (!user?.passwordHash || !user.mfaSecretSealed) {
      challenges.burn(mfaToken);
      return c.json({ error: RESTART, code: 'mfa_restart' }, 401);
    }

    if (!(await verifySecondFactor(db, secretBox, user, parsed.data.code, now()))) {
      logAuth(c, 'mfa_login_failed', { userId });
      const blocked = codeLimiter.retryAfterMs(userId);
      if (blocked > 0) {
        // Out of tries: the password has to be typed again, after the wait.
        challenges.burn(mfaToken);
        return rateLimited(c, blocked, { userId });
      }
      return c.json({ error: WRONG_CODE }, 403);
    }

    challenges.burn(mfaToken);
    codeLimiter.clear(userId);
    return deps.completeSignIn(c, user);
  });
}

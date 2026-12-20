import type { Hono } from 'hono';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AppEnv } from '../app';
import type { AuthRouteDeps } from './email';
import { hashPassword } from '../auth/password';
import { MINUTE, RateLimiter } from '../auth/rateLimit';
import { describeMailError, sendSecurityNotice } from '../email/notices';
import { passwordResetTokens, sessions, users } from '../db/schema';

const TOKEN_TTL_MS = 30 * MINUTE;

export const FORGOT_RESPONSE = {
  ok: true,
  message: "If an account uses that address, we've sent a link to reset its password.",
};
const INVALID_LINK = 'That reset link is invalid or has expired.';

const forgotInput = z.object({ email: z.string().trim().min(3).max(320).email() });
const resetInput = z.object({
  token: z.string().min(1).max(200),
  // The same rule as sign-up.
  password: z.string().min(12).max(1024),
});

export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function registerPasswordResetRoutes(app: Hono<AppEnv>, deps: AuthRouteDeps): void {
  const { db, mail, publicUrl } = deps;
  const forgotIpLimiter = new RateLimiter(10, 15 * MINUTE);
  const forgotEmailLimiter = new RateLimiter(3, 60 * MINUTE);
  const resetIpLimiter = new RateLimiter(10, 15 * MINUTE);

  const sendResetLink = async (email: string): Promise<void> => {
    if (!publicUrl || !(await mail.configured())) return;
    const [user] = await db
      .select({ id: users.id, name: users.name, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    // Accounts that sign in through an identity provider have no password to reset.
    if (!user?.passwordHash) return;

    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now.toISOString() })
        .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
      await tx.insert(passwordResetTokens).values({
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS).toISOString(),
      });
    });

    // Only ever PUBLIC_URL: a Host header is the requester's to choose.
    const link = `${publicUrl.replace(/\/+$/, '')}/reset-password?token=${token}`;
    await mail.send({
      to: email,
      subject: 'Reset your Brassworth password',
      text: [
        `Hello ${user.name},`,
        '',
        'Someone asked to reset the password for your Brassworth account. To choose a new one, open this link within 30 minutes:',
        '',
        link,
        '',
        'If you did not ask for this, ignore this email; your password stays as it is.',
      ].join('\n'),
    });
  };

  app.post('/api/auth/forgot', async (c) => {
    const parsed = forgotInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Enter your email address.' }, 400);

    const email = parsed.data.email.toLowerCase();
    const ip = deps.clientIp(c);
    const wait = Math.max(forgotIpLimiter.retryAfterMs(ip), forgotEmailLimiter.retryAfterMs(email));
    if (wait > 0) return deps.rateLimited(c, wait, {});
    forgotIpLimiter.hit(ip);
    forgotEmailLimiter.hit(email);

    // Not awaited, so the response takes the same time whether or not a message goes out.
    void sendResetLink(email).catch((error) =>
      console.warn('Could not send a password reset link:', describeMailError(error))
    );
    deps.logAuth(c, 'password_reset_requested', { email });
    return c.json(FORGOT_RESPONSE);
  });

  app.post('/api/auth/reset', async (c) => {
    const ip = deps.clientIp(c);
    const wait = resetIpLimiter.retryAfterMs(ip);
    if (wait > 0) return deps.rateLimited(c, wait, {});

    const body = await c.req.json().catch(() => null);
    const parsed = resetInput.safeParse(body);
    if (!parsed.success) {
      const tokenGiven = typeof (body as { token?: unknown } | null)?.token === 'string';
      return c.json(
        { error: tokenGiven ? 'Choose a password of at least 12 characters.' : INVALID_LINK },
        400
      );
    }

    const now = new Date().toISOString();
    // One statement claims the token, so two requests racing with it cannot both win.
    const [claimed] = await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.tokenHash, hashResetToken(parsed.data.token)),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now)
        )
      )
      .returning({ userId: passwordResetTokens.userId });
    if (!claimed) {
      resetIpLimiter.hit(ip);
      return c.json({ error: INVALID_LINK }, 400);
    }

    const [user] = await db
      .update(users)
      .set({
        passwordHash: await hashPassword(parsed.data.password),
        mustChangePassword: false,
        updatedAt: now,
      })
      .where(eq(users.id, claimed.userId))
      .returning({ email: users.email, name: users.name });
    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(eq(passwordResetTokens.userId, claimed.userId), isNull(passwordResetTokens.usedAt))
      );
    // Sign out everywhere, and do not sign in here: the next sign-in goes through
    // every check a normal one does.
    await db.delete(sessions).where(eq(sessions.userId, claimed.userId));

    deps.logAuth(c, 'password_reset', { userId: claimed.userId });
    if (user) void sendSecurityNotice(mail, 'password-changed', user, publicUrl);
    return c.json({ ok: true });
  });
}

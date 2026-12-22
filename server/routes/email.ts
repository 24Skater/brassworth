import type { Context, Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppEnv } from '../app';
import type { Database } from '../db';
import type { SecretBox } from '../auth/secretBox';
import type { RateLimiter } from '../auth/rateLimit';
import type { MailService } from '../email/mail';
import { AccessError } from '../auth/access';
import { isOperator } from '../auth/operator';
import { verifyPassword } from '../auth/password';
import { describeMailError } from '../email/notices';
import { emailSettings, users } from '../db/schema';

/** What createApp hands the email and password-reset routes. */
export interface AuthRouteDeps {
  db: Database;
  secretBox: SecretBox;
  mail: MailService;
  adminEmails: readonly string[];
  publicUrl: string | null;
  passwordLimiter: RateLimiter;
  clientIp: (c: Context) => string;
  rateLimited: (
    c: Context,
    retryAfterMs: number,
    details: { userId?: string; email?: string }
  ) => Response;
  logAuth: (
    c: Context,
    event: string,
    details?: { userId?: string; email?: string; by?: string }
  ) => void;
}

const HOSTNAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;
// Header values: a line break would let a field smuggle in extra headers.
const singleLine = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^[^\r\n]*$/);

const settingsInput = z.object({
  provider: z.string().regex(/^[a-z0-9-]{1,40}$/),
  host: z.string().trim().min(1).max(253).regex(HOSTNAME),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  username: singleLine(320).default(''),
  /** Empty keeps the stored password. */
  password: z.string().max(1024).default(''),
  fromAddress: z.string().trim().max(320).email(),
  fromName: singleLine(200).trim().default(''),
  currentPassword: z.string().max(1024).default(''),
});

const CONNECT_FAILED =
  'Could not connect to the mail server. Check the host, port and security settings.';

export function registerEmailRoutes(app: Hono<AppEnv>, deps: AuthRouteDeps): void {
  const { db, secretBox, mail, adminEmails, passwordLimiter } = deps;

  const requireOperator = async (c: Context<AppEnv>) => {
    const viewer = c.get('viewer');
    if (!viewer) throw new AccessError(401, 'Sign in to continue.');
    if (!(await isOperator(db, adminEmails, viewer))) {
      throw new AccessError(403, 'Only the person who runs this server can change email settings.');
    }
    return viewer;
  };

  /** Null when the password checks out, or the error response to return. */
  const confirmPassword = async (
    c: Context<AppEnv>,
    userId: string,
    password: string
  ): Promise<Response | null> => {
    const [user] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    // Accounts that sign in through an identity provider have nothing to re-enter,
    // as with DELETE /api/auth/me.
    if (!user?.passwordHash) return null;
    const wait = passwordLimiter.retryAfterMs(userId);
    if (wait > 0) return deps.rateLimited(c, wait, { userId });
    if (!password || !(await verifyPassword(password, user.passwordHash))) {
      passwordLimiter.hit(userId);
      deps.logAuth(c, 'email_settings_password_failed', { userId });
      return c.json({ error: 'Your password is incorrect.' }, 403);
    }
    passwordLimiter.clear(userId);
    return null;
  };

  app.get('/api/admin/email', async (c) => {
    await requireOperator(c);
    const [row] = await db.select().from(emailSettings).where(eq(emailSettings.id, 1)).limit(1);
    if (!row) return c.json({ settings: null });
    // The password stays on the server, sealed; the form only learns one is saved.
    const { passwordSealed, id: _id, updatedBy: _by, ...visible } = row;
    return c.json({ settings: { ...visible, hasPassword: Boolean(passwordSealed) } });
  });

  app.put('/api/admin/email', async (c) => {
    const viewer = await requireOperator(c);
    const parsed = settingsInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json(
        { error: 'Check the host, port (1–65535) and from address, then try again.' },
        400
      );
    }
    const { currentPassword, password, ...fields } = parsed.data;
    const refused = await confirmPassword(c, viewer.id, currentPassword);
    if (refused) return refused;

    const [existing] = await db
      .select({ passwordSealed: emailSettings.passwordSealed })
      .from(emailSettings)
      .where(eq(emailSettings.id, 1))
      .limit(1);
    const values = {
      ...fields,
      passwordSealed: password ? secretBox.seal(password) : (existing?.passwordSealed ?? null),
      updatedAt: new Date().toISOString(),
      updatedBy: viewer.id,
    };
    await db
      .insert(emailSettings)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: emailSettings.id, set: values });

    deps.logAuth(c, 'email_settings_saved', { userId: viewer.id });
    return c.json({ ok: true });
  });

  app.post('/api/admin/email/test', async (c) => {
    const viewer = await requireOperator(c);
    const body = (await c.req.json().catch(() => null)) as { currentPassword?: unknown } | null;
    const password = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const refused = await confirmPassword(c, viewer.id, password);
    if (refused) return refused;

    if (!(await mail.configured())) {
      return c.json({ error: 'Save the email settings first.' }, 400);
    }
    try {
      await mail.send({
        to: viewer.email,
        subject: 'Brassworth test email',
        text: `Hello ${viewer.name},\n\nThis is a test from your Brassworth server. Email is working.`,
      });
    } catch (error) {
      // Details stay in the server log: echoing them would let the form probe the network.
      console.warn('Test email failed:', describeMailError(error));
      return c.json({ error: CONNECT_FAILED }, 502);
    }
    return c.json({ ok: true, sentTo: viewer.email });
  });
}

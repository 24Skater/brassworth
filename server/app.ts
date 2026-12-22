import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { getConnInfo } from '@hono/node-server/conninfo';
import { and, eq, getTableColumns, inArray, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Database } from './db';
import { createSecretBox, type SecretBox } from './auth/secretBox';
import {
  memberships,
  oidcAccounts,
  organizations,
  passwordResetTokens,
  sessions,
  userRoles,
  users,
} from './db/schema';
import { hashPassword, ServerBusyError, verifyPassword } from './auth/password';
import {
  buildClearedSessionCookie,
  buildSessionCookie,
  generateSessionToken,
  hashSessionToken,
  isExpired,
  readSessionCookie,
  sessionExpiry,
  SESSION_TTL_HOURS,
} from './auth/session';
import { AccessError, isRole, requireOrgAccess, type Role } from './auth/access';
import {
  COLLECTIONS,
  MAX_REPLACE_ROWS,
  isCollection,
  isConstraintError,
} from './routes/collections';
import { catalogueSourceFrom, fetchCatalogue } from './gear/catalogueSource';
import {
  LoginAttemptStore,
  buildAuthorizationUrl,
  decideLink,
  getConfiguration,
  identityFromClaims,
  readOidcSettings,
  type OidcSettings,
} from './auth/oidc';
import { authorizationCodeGrant } from 'openid-client';
import { MINUTE, RateLimiter, tooManyAttemptsMessage } from './auth/rateLimit';
import { isAdminEmail, isOperator, noAccountsYet } from './auth/operator';
import { createMailService, createSmtpMailer, type CreateMailer } from './email/mail';
import { sendSecurityNotice } from './email/notices';
import { registerEmailRoutes } from './routes/email';
import { registerPasswordResetRoutes } from './routes/passwordReset';
import { acceptInvite, findInvite, INVALID_INVITE, registerMemberRoutes } from './routes/members';
import { MfaChallenges } from './auth/mfa';
import { registerMfaRoutes } from './routes/mfa';

const MB = 1024 * 1024;
const DEFAULT_BODY_LIMIT = 1 * MB;
// Photos and documents travel inside records as base64 data URLs (a 5 MB photo
// is about 7 MB encoded), and a restore sends a whole collection in one PUT.
const COLLECTION_BODY_LIMIT = 25 * MB;
const COLLECTION_PATH = /^\/api\/orgs\/[^/]+\/[^/]+(\/[^/]+)?$/;

export interface AppOptions {
  db: Database;
  /** Cookies are only marked Secure when the deployment is actually on HTTPS. */
  secureCookies?: boolean;
  /** Null disables single sign-on entirely, which is the default. */
  oidc?: OidcSettings | null;
  /** Where the browser lands after a successful provider sign-in. */
  postLoginRedirect?: string;
  /** False closes sign-up, except for the very first account. Default open. */
  allowSignup?: boolean;
  /** Read the client IP from X-Forwarded-For. Only behind a proxy that sets it. */
  trustProxy?: boolean;
  /** Encrypts secrets kept in the database. Defaults to a throwaway key, for tests. */
  secretBox?: SecretBox;
  /** Server operators (ADMIN_EMAILS). Empty means the first account created. */
  adminEmails?: readonly string[];
  /** The address people reach the app at (PUBLIC_URL), for links in emails. */
  publicUrl?: string | null;
  /** Builds the SMTP transport. Tests pass a fake that records messages. */
  createMailer?: CreateMailer;
  /** The clock for authenticator codes and their sign-in step. Injectable for tests. */
  now?: () => number;
}

export interface Viewer {
  id: string;
  email: string;
  name: string;
  mustChangePassword: boolean;
  /** False for accounts that only sign in through an identity provider. */
  hasPassword: boolean;
  mfaEnabled: boolean;
}

/**
 * What someone who must change their password can still do: see who they are,
 * change it, or leave. Everything else waits until the temporary password is gone.
 */
const ALLOWED_BEFORE_PASSWORD_CHANGE = new Set([
  'GET /api/health',
  'GET /api/auth/config',
  'GET /api/auth/me',
  'POST /api/auth/password',
  'POST /api/auth/logout',
  'POST /api/auth/login',
  'POST /api/auth/login/mfa',
  'POST /api/auth/signup',
  'POST /api/auth/forgot',
  'POST /api/auth/reset',
]);

export type Env = { Variables: { viewer: Viewer | null } };
export type AppEnv = Env;

const credentials = z.object({
  email: z.string().trim().min(3).max(320).email(),
  password: z.string().min(12).max(1024),
});

const displayName = z.string().trim().min(1).max(200);

const signup = credentials.extend({
  name: displayName,
  /** An invite link's token: joins the property, even when sign-up is closed. */
  invite: z.string().min(1).max(200).optional(),
});

const profilePatch = z.object({ name: displayName });

const passwordChange = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: credentials.shape.password,
});

const orgFields = z.object({
  name: z.string().trim().min(1).max(200),
  type: z.enum(['home', 'church', 'small_business', 'other']),
  address: z.string().trim().max(500).optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
});
const orgInput = orgFields.extend({ type: orgFields.shape.type.default('home') });
// No defaults here: zod 4 fills defaults into missing optional fields, which
// would quietly reset a church to 'home' on an update that only sent a name.
const orgPatch = orgFields.partial();

const normaliseEmail = (email: string) => email.trim().toLowerCase();

export function createApp({
  db,
  secureCookies = false,
  oidc,
  postLoginRedirect = '/dashboard',
  allowSignup = true,
  trustProxy = false,
  secretBox = createSecretBox(randomBytes(32)),
  adminEmails = [],
  publicUrl = null,
  createMailer = createSmtpMailer,
  now = Date.now,
}: AppOptions) {
  const app = new Hono<Env>();
  const oidcSettings = oidc === undefined ? readOidcSettings() : oidc;
  const loginAttempts = new LoginAttemptStore();
  const loginLimiter = new RateLimiter(5, 15 * MINUTE);
  // Failed logins per IP across every email, so one address cannot spray a password at many accounts.
  const loginIpLimiter = new RateLimiter(20, 15 * MINUTE);
  const signupLimiter = new RateLimiter(10, 60 * MINUTE);
  const passwordLimiter = new RateLimiter(5, 15 * MINUTE);
  const mfaChallenges = new MfaChallenges(now);
  const logEvents = process.env.NODE_ENV !== 'test';
  const mail = createMailService(db, secretBox, createMailer);

  const clientIp = (c: Context): string => {
    if (trustProxy) {
      // The rightmost entry is the one our own proxy appended; anything left of
      // it came from the client and can be forged. One trusted proxy only.
      const last = c.req.header('x-forwarded-for')?.split(',').pop()?.trim();
      if (last) return last;
    }
    try {
      return getConnInfo(c).remote.address ?? 'unknown';
    } catch {
      // app.request() in tests has no socket.
      return 'unknown';
    }
  };

  /** One structured line per auth event. Never pass a password in here. */
  const logAuth = (
    c: Context,
    event: string,
    /** `by` is who did it, when that is not the person it happened to. */
    details: { userId?: string; email?: string; by?: string } = {}
  ): void => {
    if (!logEvents) return;
    console.info(
      JSON.stringify({ event, ...details, ip: clientIp(c), at: new Date().toISOString() })
    );
  };

  const rateLimited = (
    c: Context,
    retryAfterMs: number,
    details: { userId?: string; email?: string }
  ) => {
    logAuth(c, 'rate_limited', details);
    c.header('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
    return c.json({ error: tooManyAttemptsMessage(retryAfterMs) }, 429);
  };

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // OCR (tesseract.js) loads its worker and core from jsdelivr via
        // importScripts in a blob: worker, and needs WebAssembly. No 'unsafe-eval'.
        // Exact package paths only, mirroring src/lib/ocrAssets.ts, so the rest
        // of the CDN (anyone's npm package) cannot run script here.
        scriptSrc: [
          "'self'",
          "'wasm-unsafe-eval'",
          'https://cdn.jsdelivr.net/npm/tesseract.js@v6.0.1/dist/worker.min.js',
          'https://cdn.jsdelivr.net/npm/tesseract.js-core@v6.0.0/',
        ],
        workerSrc: [
          "'self'",
          'blob:',
          'https://cdn.jsdelivr.net/npm/tesseract.js@v6.0.1/dist/worker.min.js',
        ],
        connectSrc: [
          "'self'",
          'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/',
          'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.3/dist/reader/',
        ],
        styleSrc: ["'self'", "'unsafe-inline'"],
        // Photos are data: URLs and exports blob:; nothing needs remote images.
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
      xFrameOptions: 'DENY',
      referrerPolicy: 'strict-origin-when-cross-origin',
      // camera=(self), not (): an empty allowlist kills gear-label scanning.
      permissionsPolicy: { camera: ['self'], microphone: [], geolocation: [] },
      // HSTS over plain http on a LAN would be ignored at best; only send it on HTTPS.
      strictTransportSecurity: secureCookies ? 'max-age=31536000; includeSubDomains' : false,
    })
  );

  app.use('/api/*', (c, next) =>
    bodyLimit({
      maxSize: COLLECTION_PATH.test(c.req.path) ? COLLECTION_BODY_LIMIT : DEFAULT_BODY_LIMIT,
      onError: (ctx) => ctx.json({ error: 'That request is too large.' }, 413),
    })(c, next)
  );

  // Compare host only: behind a TLS-terminating proxy the app sees http:// while
  // the browser's Origin says https://.
  app.use(
    '/api/*',
    csrf({
      origin: (origin, c) =>
        URL.canParse(origin) && new URL(origin).host === new URL(c.req.url).host,
    })
  );

  const lookupRole = async (userId: string, organizationId: string): Promise<Role | null> => {
    const [row] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.organizationId, organizationId)))
      .limit(1);

    return row && isRole(row.role) ? row.role : null;
  };

  /** Resolve the session cookie into a viewer, or null. Never throws. */
  app.use('*', async (c, next) => {
    c.set('viewer', null);

    const token = readSessionCookie(c.req.header('cookie'));
    if (!token) return next();

    const [row] = await db
      .select({
        userId: sessions.userId,
        expiresAt: sessions.expiresAt,
        email: users.email,
        name: users.name,
        mustChangePassword: users.mustChangePassword,
        passwordHash: users.passwordHash,
        mfaSecretSealed: users.mfaSecretSealed,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hashSessionToken(token)))
      .limit(1);

    if (!row) return next();

    if (isExpired(row.expiresAt)) {
      // Clean up rather than leaving dead rows to accumulate.
      await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
      return next();
    }

    c.set('viewer', {
      id: row.userId,
      email: row.email,
      name: row.name,
      mustChangePassword: row.mustChangePassword,
      hasPassword: row.passwordHash !== null,
      mfaEnabled: row.mfaSecretSealed !== null,
    });
    return next();
  });

  app.use('/api/*', async (c, next) => {
    const viewer = c.get('viewer');
    if (
      viewer?.mustChangePassword &&
      !ALLOWED_BEFORE_PASSWORD_CHANGE.has(`${c.req.method} ${c.req.path}`)
    ) {
      return c.json(
        { error: 'Choose a new password before continuing.', code: 'password_change_required' },
        403
      );
    }
    return next();
  });

  app.onError((error, c) => {
    if (error instanceof AccessError) {
      return c.json({ error: error.message }, error.status);
    }
    if (error instanceof ServerBusyError) {
      c.header('Retry-After', '5');
      return c.json({ error: error.message }, 503);
    }
    if (error instanceof HTTPException) {
      // csrf() throws a bare 403 with no message.
      return c.json({ error: error.message || 'That request was refused.' }, error.status);
    }
    console.error('Unhandled error:', error);
    return c.json({ error: 'Something went wrong.' }, 500);
  });

  app.get('/api/health', (c) => c.json({ ok: true }));

  /**
   * The optional vendor catalogue.
   *
   * Off unless a self-hoster sets GEAR_CATALOGUE_URL, and the API key that goes
   * with it never leaves the server — that is the whole reason this is a route
   * rather than a fetch from the browser. The client validates whatever comes
   * back against the same rules as the shipped catalogue, so a vendor document
   * gets no more trust than a bundled one.
   */
  app.get('/api/catalogue', async (c) => {
    const outcome = await fetchCatalogue(catalogueSourceFrom());

    switch (outcome.status) {
      case 'disabled':
        return c.json({ configured: false });
      case 'ok':
        return c.json({ configured: true, name: outcome.name, document: outcome.document });
      case 'refused':
        return c.json({ configured: true, error: outcome.reason }, 400);
      case 'error':
        return c.json({ configured: true, error: outcome.reason }, 502);
    }
  });

  // --- Authentication ---

  const signupOpen = async (): Promise<boolean> => {
    if (allowSignup) return true;
    // The first account can always be created, or a closed server is unusable.
    const [anyone] = await db.select({ id: users.id }).from(users).limit(1);
    return !anyone;
  };

  app.get('/api/auth/config', async (c) =>
    c.json({
      signupOpen: await signupOpen(),
      passwordResetByEmail: Boolean(publicUrl) && (await mail.configured()),
    })
  );

  app.post('/api/auth/signup', async (c) => {
    const ip = clientIp(c);
    const wait = signupLimiter.retryAfterMs(ip);
    if (wait > 0) return rateLimited(c, wait, {});
    signupLimiter.hit(ip);

    const parsed = signup.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json(
        { error: 'Enter a name, an email address, and a password of at least 12 characters.' },
        400
      );
    }

    const invite = parsed.data.invite;
    if (invite && !(await findInvite(db, invite))) return c.json({ error: INVALID_INVITE }, 404);
    if (!invite && !(await signupOpen())) {
      return c.json(
        { error: 'Sign-up is closed on this server. Ask the owner for an account.' },
        403
      );
    }

    const email = normaliseEmail(parsed.data.email);
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    const first = await noAccountsYet(db);
    // An ADMIN_EMAILS address can only be claimed by the first account: anyone
    // else signing up with it would become an operator. Same reply as a taken address.
    if (existing || (!first && isAdminEmail(adminEmails, email))) {
      // Deliberately the same wording a caller cannot use to enumerate accounts
      // beyond what a signup form inevitably reveals.
      return c.json({ error: 'That email address is already registered.' }, 409);
    }

    const userId = randomUUID();
    const account = {
      id: userId,
      email,
      name: parsed.data.name,
      passwordHash: await hashPassword(parsed.data.password),
      isOperator: first,
    };
    // Together, so an invite spent by someone else a moment ago leaves no account behind.
    await db.transaction(async (tx) => {
      await tx.insert(users).values(account);
      if (invite && !(await acceptInvite(tx, invite, userId))) {
        throw new AccessError(404, INVALID_INVITE);
      }
    });

    const token = await startSession(userId);
    c.header('Set-Cookie', buildSessionCookie(token, cookieOptions()));
    logAuth(c, 'signup', { userId, email });
    const user = { id: userId, email, name: parsed.data.name, mustChangePassword: false };
    return c.json({ user: { ...user, hasPassword: true, mfaEnabled: false } }, 201);
  });

  app.post('/api/auth/login', async (c) => {
    const parsed = credentials.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'Enter your email address and password.' }, 400);
    }

    const email = normaliseEmail(parsed.data.email);
    const ip = clientIp(c);
    const limitKey = `${ip}|${email}`;
    const wait = Math.max(loginLimiter.retryAfterMs(limitKey), loginIpLimiter.retryAfterMs(ip));
    if (wait > 0) return rateLimited(c, wait, { email });

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

    // Hash even when the account does not exist or has no password (signs in
    // through an identity provider), so neither case is told apart by timing
    // or by the response.
    const hash = user?.passwordHash ?? (await placeholderHash());
    const valid = await verifyPassword(parsed.data.password, hash);

    if (!user?.passwordHash || !valid) {
      loginLimiter.hit(limitKey);
      loginIpLimiter.hit(ip);
      logAuth(c, 'login_failed', { email });
      return c.json({ error: 'Email address or password is incorrect.' }, 401);
    }

    loginLimiter.clear(limitKey);
    if (user.mfaSecretSealed) {
      // The password was right but is not enough: no session until the code step.
      logAuth(c, 'login_mfa_required', { userId: user.id, email: user.email });
      return c.json({ mfaRequired: true, mfaToken: mfaChallenges.issue(user.id) });
    }
    return completeSignIn(c, user);
  });

  registerMfaRoutes(app, {
    db,
    secretBox,
    now,
    challenges: mfaChallenges,
    passwordLimiter,
    clientIp,
    rateLimited,
    logAuth,
    completeSignIn,
    notify: (kind, user) => void sendSecurityNotice(mail, kind, user, publicUrl),
  });

  app.post('/api/auth/logout', async (c) => {
    const token = readSessionCookie(c.req.header('cookie'));
    if (token) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
    }
    logAuth(c, 'logout', { userId: c.get('viewer')?.id });
    c.header('Set-Cookie', buildClearedSessionCookie(secureCookies));
    return c.json({ ok: true });
  });

  app.get('/api/auth/me', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Not signed in.' }, 401);
    return c.json({ user: { ...viewer, isOperator: await isOperator(db, adminEmails, viewer) } });
  });

  app.patch('/api/auth/me', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Not signed in.' }, 401);

    const parsed = profilePatch.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Enter a name of up to 200 characters.' }, 400);

    await db.update(users).set({ name: parsed.data.name }).where(eq(users.id, viewer.id));
    return c.json({ user: { ...viewer, name: parsed.data.name } });
  });

  app.post('/api/auth/password', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Not signed in.' }, 401);

    const parsed = passwordChange.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json(
        { error: 'Enter your current password and a new one of at least 12 characters.' },
        400
      );
    }

    const [user] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, viewer.id))
      .limit(1);
    if (!user?.passwordHash) {
      return c.json({ error: 'This account signs in through your identity provider.' }, 400);
    }
    const wait = passwordLimiter.retryAfterMs(viewer.id);
    if (wait > 0) return rateLimited(c, wait, { userId: viewer.id });
    if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
      passwordLimiter.hit(viewer.id);
      logAuth(c, 'password_change_failed', { userId: viewer.id });
      return c.json({ error: 'Your current password is incorrect.' }, 403);
    }
    passwordLimiter.clear(viewer.id);
    if (parsed.data.newPassword === parsed.data.currentPassword) {
      return c.json({ error: 'Choose a password different from the current one.' }, 400);
    }

    await db
      .update(users)
      .set({ passwordHash: await hashPassword(parsed.data.newPassword), mustChangePassword: false })
      .where(eq(users.id, viewer.id));

    // A changed password should lock out anyone else holding a session, which
    // is usually why it is being changed. This device stays signed in.
    const token = readSessionCookie(c.req.header('cookie'))!;
    await db
      .delete(sessions)
      .where(and(eq(sessions.userId, viewer.id), ne(sessions.tokenHash, hashSessionToken(token))));
    // A reset link sent before the change must not undo it.
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date().toISOString() })
      .where(and(eq(passwordResetTokens.userId, viewer.id), isNull(passwordResetTokens.usedAt)));

    logAuth(c, 'password_changed', { userId: viewer.id });
    void sendSecurityNotice(mail, 'password-changed', viewer, publicUrl);
    return c.json({ ok: true });
  });

  /**
   * Delete your own account. Properties only you belong to go with it; a
   * property you are the last admin of, with other members, blocks deletion
   * rather than leaving them stranded with nobody able to manage it.
   */
  app.delete('/api/auth/me', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Not signed in.' }, 401);

    const body = (await c.req.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === 'string' ? body.password : '';

    const [user] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, viewer.id))
      .limit(1);
    if (user?.passwordHash) {
      const wait = passwordLimiter.retryAfterMs(viewer.id);
      if (wait > 0) return rateLimited(c, wait, { userId: viewer.id });
      if (!password || !(await verifyPassword(password, user.passwordHash))) {
        passwordLimiter.hit(viewer.id);
        logAuth(c, 'account_delete_failed', { userId: viewer.id });
        return c.json({ error: 'Your password is incorrect.' }, 403);
      }
      passwordLimiter.clear(viewer.id);
    }

    // One transaction: the last-admin check and every delete see the same rows,
    // and a failure partway leaves the account and its properties untouched.
    const stranded = await db.transaction(async (tx) => {
      const mine = await tx
        .select({
          organizationId: memberships.organizationId,
          role: memberships.role,
          name: organizations.name,
        })
        .from(memberships)
        .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
        .where(eq(memberships.userId, viewer.id));

      const orgIds = mine.map((row) => row.organizationId);
      const others =
        orgIds.length === 0
          ? []
          : await tx
              .select({ organizationId: memberships.organizationId, role: memberships.role })
              .from(memberships)
              .where(
                and(inArray(memberships.organizationId, orgIds), ne(memberships.userId, viewer.id))
              );

      const othersIn = (orgId: string) => others.filter((row) => row.organizationId === orgId);
      const blocked = mine.filter(
        (row) =>
          row.role === 'ADMIN' &&
          othersIn(row.organizationId).length > 0 &&
          !othersIn(row.organizationId).some((other) => other.role === 'ADMIN')
      );
      if (blocked.length > 0) return blocked.map((row) => row.name);

      // Cascades take each solo property's memberships, items and the rest, as
      // DELETE /api/orgs/:orgId does.
      const solo = mine.filter((row) => othersIn(row.organizationId).length === 0);
      if (solo.length > 0) {
        await tx.delete(organizations).where(
          inArray(
            organizations.id,
            solo.map((row) => row.organizationId)
          )
        );
      }
      // user_roles has no foreign key to users, so it is cleared by hand. Sessions,
      // memberships and OIDC links cascade from the user row.
      await tx.delete(userRoles).where(eq(userRoles.userId, viewer.id));
      await tx.delete(users).where(eq(users.id, viewer.id));
      return [];
    });

    if (stranded.length > 0) {
      return c.json(
        {
          error: `You are the only admin of ${stranded.join(', ')}. Make someone else an admin or delete the property first.`,
        },
        409
      );
    }

    logAuth(c, 'account_deleted', { userId: viewer.id, email: viewer.email });
    c.header('Set-Cookie', buildClearedSessionCookie(secureCookies));
    return c.json({ ok: true });
  });

  const authRouteDeps = {
    db,
    secretBox,
    mail,
    adminEmails,
    publicUrl,
    passwordLimiter,
    clientIp,
    rateLimited,
    logAuth,
  };
  registerPasswordResetRoutes(app, authRouteDeps);
  registerEmailRoutes(app, authRouteDeps);
  // Before the collection routes, which match any /api/orgs/:orgId/:name.
  registerMemberRoutes(app, { ...authRouteDeps, lookupRole });

  // --- Sign-in through an identity provider ---
  //
  // Absent unless configured. A self-hoster who wants local accounts only never
  // sets these variables and never sees this path.

  app.get('/api/auth/oidc/status', (c) =>
    c.json(oidcSettings ? { enabled: true, label: oidcSettings.label } : { enabled: false })
  );

  app.get('/api/auth/oidc/start', async (c) => {
    if (!oidcSettings) return c.json({ error: 'Single sign-on is not configured.' }, 404);

    try {
      const { url } = await buildAuthorizationUrl(oidcSettings, loginAttempts);
      return c.redirect(url);
    } catch (error) {
      console.error('Could not start single sign-on:', error);
      return c.json({ error: 'Could not reach the identity provider.' }, 502);
    }
  });

  app.get('/api/auth/oidc/callback', async (c) => {
    if (!oidcSettings) return c.json({ error: 'Single sign-on is not configured.' }, 404);

    const state = c.req.query('state');
    // Consumed whether or not it turns out valid, so a state cannot be replayed.
    const attempt = state ? loginAttempts.take(state) : null;
    if (!attempt) {
      return c.json({ error: 'That sign-in attempt has expired. Try again.' }, 400);
    }

    let identity;
    try {
      const config = await getConfiguration(oidcSettings);
      const tokens = await authorizationCodeGrant(config, new URL(c.req.url), {
        pkceCodeVerifier: attempt.codeVerifier,
        expectedNonce: attempt.nonce,
        expectedState: state,
      });
      identity = identityFromClaims((tokens.claims() ?? {}) as Record<string, unknown>);
    } catch (error) {
      console.error('Single sign-on callback failed:', error);
      return c.json({ error: 'Could not complete sign-in.' }, 401);
    }

    const [link] = await db
      .select({ userId: oidcAccounts.userId })
      .from(oidcAccounts)
      .where(
        and(
          eq(oidcAccounts.provider, oidcSettings.provider),
          eq(oidcAccounts.subject, identity.subject)
        )
      )
      .limit(1);

    const [byEmail] = identity.email
      ? await db
          .select({ id: users.id, mfaSecretSealed: users.mfaSecretSealed })
          .from(users)
          .where(eq(users.email, identity.email))
          .limit(1)
      : [];

    const outcome = decideLink(
      identity,
      link?.userId ?? null,
      byEmail?.id ?? null,
      Boolean(byEmail?.mfaSecretSealed)
    );

    if (outcome.action === 'refuse') {
      return c.json({ error: outcome.reason }, 403);
    }

    let userId: string;
    if (outcome.action === 'create') {
      const first = await noAccountsYet(db);
      if (!first && outcome.email && isAdminEmail(adminEmails, outcome.email)) {
        return c.json({ error: 'That email address is reserved on this server.' }, 403);
      }
      userId = randomUUID();
      await db.insert(users).values({
        isOperator: first,
        id: userId,
        // A provider that sends no address still gets a usable local record.
        email: outcome.email ?? `${identity.subject}@${oidcSettings.provider}.local`,
        name: outcome.name ?? 'New user',
        // No password: this account signs in through the provider only.
        passwordHash: null,
      });
    } else {
      userId = outcome.userId;
    }

    if (outcome.action !== 'existing-link') {
      await db
        .insert(oidcAccounts)
        .values({ provider: oidcSettings.provider, subject: identity.subject, userId })
        .onConflictDoNothing();
    }

    const token = await startSession(userId);
    c.header('Set-Cookie', buildSessionCookie(token, cookieOptions()));
    return c.redirect(postLoginRedirect);
  });

  // --- Organisations ---

  app.get('/api/orgs', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);

    const rows = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        type: organizations.type,
        address: organizations.address,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
      .where(eq(memberships.userId, viewer.id));

    return c.json({ organizations: rows });
  });

  app.post('/api/orgs', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);

    const parsed = orgInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Give the property a name.' }, 400);

    const id = randomUUID();
    await db.insert(organizations).values({
      id,
      name: parsed.data.name,
      type: parsed.data.type,
      address: parsed.data.address ?? null,
      currency: parsed.data.currency ?? null,
    });
    // The creator is its administrator; without this they could not see what
    // they just made.
    await db.insert(memberships).values({
      id: randomUUID(),
      userId: viewer.id,
      organizationId: id,
      role: 'ADMIN',
    });

    return c.json({ organization: { id, name: parsed.data.name, type: parsed.data.type } }, 201);
  });

  app.patch('/api/orgs/:orgId', async (c) => {
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageOrganization');

    const parsed = orgPatch.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'That update is not valid.' }, 400);

    await db
      .update(organizations)
      .set({ ...parsed.data, updatedAt: new Date().toISOString() })
      .where(eq(organizations.id, orgId));

    const [organization] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);

    return c.json({ organization });
  });

  app.delete('/api/orgs/:orgId', async (c) => {
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageOrganization');

    // Cascades take the memberships, items, events and everything else with it.
    await db.delete(organizations).where(eq(organizations.id, orgId));
    return c.json({ ok: true });
  });

  // --- Memberships and users ---
  //
  // Both are scoped to organisations the caller belongs to. Returning every
  // membership row would let anyone enumerate the whole install.

  app.get('/api/memberships', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);

    const mine = await db
      .select({ organizationId: memberships.organizationId })
      .from(memberships)
      .where(eq(memberships.userId, viewer.id));

    const orgIds = mine.map((row) => row.organizationId);
    if (orgIds.length === 0) return c.json({ memberships: [] });

    const rows = await db
      .select()
      .from(memberships)
      .where(inArray(memberships.organizationId, orgIds));

    return c.json({ memberships: rows });
  });

  app.get('/api/users', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);

    const mine = await db
      .select({ organizationId: memberships.organizationId })
      .from(memberships)
      .where(eq(memberships.userId, viewer.id));

    const orgIds = mine.map((row) => row.organizationId);
    if (orgIds.length === 0) return c.json({ users: [] });

    const rows = await db
      .selectDistinct({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(memberships, eq(memberships.userId, users.id))
      .where(inArray(memberships.organizationId, orgIds));

    // Password hashes never leave the server, not even to an admin.
    return c.json({ users: rows });
  });

  // --- Tenant-scoped collections ---
  //
  // One router for every collection. The guard is applied here, once, rather
  // than repeated across eleven near-identical route sets where it could be
  // forgotten in exactly one of them.

  const resolveCollection = (name: string) => {
    if (!isCollection(name)) throw new AccessError(404, 'Unknown collection.');
    return COLLECTIONS[name];
  };

  app.get('/api/orgs/:orgId/:collection', async (c) => {
    const spec = resolveCollection(c.req.param('collection'));
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, spec.read);

    const rows = await db.select().from(spec.table).where(eq(spec.table.organizationId, orgId));
    return c.json({ rows });
  });

  app.post('/api/orgs/:orgId/:collection', async (c) => {
    const spec = resolveCollection(c.req.param('collection'));
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, spec.write);

    const parsed = spec.schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'That record is not valid.' }, 400);

    // Records created offline arrive with an id already; ones created through a
    // plain POST do not.
    const id = typeof parsed.data.id === 'string' ? parsed.data.id : randomUUID();

    // organizationId comes from the verified path, never the body.
    try {
      await db
        .insert(spec.table)
        .values({ ...parsed.data, id, organizationId: orgId } as never)
        .onConflictDoNothing();
    } catch (error) {
      if (isConstraintError(error)) return c.json({ error: 'That record is not valid.' }, 400);
      throw error;
    }

    const [row] = await db
      .select()
      .from(spec.table)
      .where(and(eq(spec.table.id, id), eq(spec.table.organizationId, orgId)))
      .limit(1);

    return c.json({ row }, 201);
  });

  app.patch('/api/orgs/:orgId/:collection/:id', async (c) => {
    const spec = resolveCollection(c.req.param('collection'));
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, spec.write);

    // The patch schema has no id or organizationId and strips unknown keys: one
    // would move a record, the other would move it into somebody else's property.
    const parsed = spec.patch.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success || Object.keys(parsed.data).length === 0)
      return c.json({ error: 'That update is not valid.' }, 400);

    try {
      await db
        .update(spec.table)
        .set(parsed.data as never)
        .where(and(eq(spec.table.id, c.req.param('id')), eq(spec.table.organizationId, orgId)));
    } catch (error) {
      if (isConstraintError(error)) return c.json({ error: 'That update is not valid.' }, 400);
      throw error;
    }

    const [row] = await db
      .select()
      .from(spec.table)
      .where(and(eq(spec.table.id, c.req.param('id')), eq(spec.table.organizationId, orgId)))
      .limit(1);

    if (!row) return c.json({ error: 'That record does not exist.' }, 404);
    return c.json({ row });
  });

  app.delete('/api/orgs/:orgId/:collection/:id', async (c) => {
    const spec = resolveCollection(c.req.param('collection'));
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, spec.write);

    await db
      .delete(spec.table)
      .where(and(eq(spec.table.id, c.req.param('id')), eq(spec.table.organizationId, orgId)));

    return c.json({ ok: true });
  });

  /** Whole-collection replace, backing the provider's replaceCollection. */
  app.put('/api/orgs/:orgId/:collection', async (c) => {
    const spec = resolveCollection(c.req.param('collection'));
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, spec.write);

    const body = await c.req.json().catch(() => null);
    const rows = (body as { rows?: unknown })?.rows;
    if (Array.isArray(rows) && rows.length > MAX_REPLACE_ROWS)
      return c.json({ error: `At most ${MAX_REPLACE_ROWS} records can be replaced at once.` }, 413);
    const parsed = z.array(spec.schema).safeParse(rows);
    if (!parsed.success) return c.json({ error: 'Those records are not valid.' }, 400);

    const values = parsed.data.map((row) => ({
      ...row,
      id: typeof row.id === 'string' ? row.id : randomUUID(),
      organizationId: orgId,
    }));

    // Delete only the rows that left the list and upsert the rest, all or nothing.
    // Deleting a row that stays would cascade: replacing items once wiped every
    // item's history. Chunked to stay under SQLite's bound-variable limit.
    const kept = new Set(values.map((row) => row.id));
    const overwrite = Object.fromEntries(
      Object.entries(getTableColumns(spec.table)).map(([key, column]) => [
        key,
        sql.raw(`excluded."${column.name}"`),
      ])
    );
    try {
      await db.transaction(async (tx) => {
        const stored = await tx
          .select({ id: spec.table.id })
          .from(spec.table)
          .where(eq(spec.table.organizationId, orgId));
        const removed = stored.map((row) => row.id).filter((id) => !kept.has(id));
        for (let start = 0; start < removed.length; start += 200) {
          await tx
            .delete(spec.table)
            .where(inArray(spec.table.id, removed.slice(start, start + 200)));
        }
        for (let start = 0; start < values.length; start += 200) {
          const chunk = values.slice(start, start + 200);
          const written = await tx
            .insert(spec.table)
            .values(chunk as never)
            .onConflictDoUpdate({
              target: spec.table.id,
              set: overwrite as never,
              setWhere: eq(spec.table.organizationId, orgId),
            })
            .returning({ id: spec.table.id });
          // Fewer rows back means an id belongs to another property.
          if (written.length !== chunk.length)
            throw new HTTPException(400, { message: 'Those records are not valid.' });
        }
      });
    } catch (error) {
      if (isConstraintError(error)) return c.json({ error: 'Those records are not valid.' }, 400);
      throw error;
    }

    return c.json({ ok: true, count: parsed.data.length });
  });

  async function completeSignIn(c: Context, user: typeof users.$inferSelect) {
    const token = await startSession(user.id);
    c.header('Set-Cookie', buildSessionCookie(token, cookieOptions()));
    logAuth(c, 'login', { userId: user.id, email: user.email });
    return c.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        mustChangePassword: user.mustChangePassword,
        hasPassword: user.passwordHash !== null,
        mfaEnabled: user.mfaSecretSealed !== null,
      },
    });
  }

  function cookieOptions() {
    return { secure: secureCookies, maxAgeSeconds: SESSION_TTL_HOURS * 60 * 60 };
  }

  async function startSession(userId: string): Promise<string> {
    const token = generateSessionToken();
    await db.insert(sessions).values({
      tokenHash: hashSessionToken(token),
      userId,
      expiresAt: sessionExpiry(),
    });
    return token;
  }

  return app;
}

let cachedPlaceholder: string | undefined;

/** A real hash to compare against when no account matched, for constant time. */
async function placeholderHash(): Promise<string> {
  cachedPlaceholder ??= await hashPassword(randomUUID());
  return cachedPlaceholder;
}

import { describe, it, expect, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp, type AppOptions } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import { memberships, organizations, sessions, users } from '../../server/db/schema';
import { RateLimiter } from '../../server/auth/rateLimit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  TESSERACT_CORE_VERSION,
  TESSERACT_VERSION,
  TESSERACT_WORKER_OPTIONS,
  ZXING_WASM_BASE,
  ZXING_WASM_VERSION,
} from '../../src/lib/ocrAssets';

/** Rate limits, headers, body limits, CSRF, closed sign-up and account deletion. */

const PASSWORD = 'correct horse battery staple';
const JSON_HEADERS = { 'content-type': 'application/json' };

let db: Database;
let client: ReturnType<typeof createDatabase>['client'];
let app: ReturnType<typeof createApp>;

async function build(options: Partial<AppOptions> = {}) {
  const created = createDatabase(':memory:');
  await migrate(created.client);
  db = created.db;
  client = created.client;
  app = createApp({ db, ...options });
}

beforeEach(() => build());

function cookieFrom(res: Response): string {
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

async function signUp(email: string): Promise<{ cookie: string; id: string }> {
  const res = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ email, name: email, password: PASSWORD }),
  });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { user: { id: string } };
  return { cookie: cookieFrom(res), id: body.user.id };
}

const login = (email: string, password: string) =>
  app.request('/api/auth/login', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ email, password }),
  });

async function createOrg(cookie: string, name: string): Promise<string> {
  const res = await app.request('/api/orgs', {
    method: 'POST',
    headers: { ...JSON_HEADERS, cookie },
    body: JSON.stringify({ name, type: 'home' }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { organization: { id: string } }).organization.id;
}

const deleteAccount = (cookie: string, password?: string) =>
  app.request('/api/auth/me', {
    method: 'DELETE',
    headers: { ...JSON_HEADERS, cookie },
    body: JSON.stringify(password === undefined ? {} : { password }),
  });

describe('RateLimiter', () => {
  it('blocks at the limit and reopens when the window ends', () => {
    let now = 0;
    const limiter = new RateLimiter(2, 1000, () => now);
    limiter.hit('k');
    expect(limiter.retryAfterMs('k')).toBe(0);
    limiter.hit('k');
    expect(limiter.retryAfterMs('k')).toBe(1000);
    now = 1000;
    expect(limiter.retryAfterMs('k')).toBe(0);
  });
});

describe('login rate limit', () => {
  it('locks out after 5 failures, and a correct password before that clears the count', async () => {
    await signUp('lock@example.com');

    for (let i = 0; i < 4; i++)
      expect((await login('lock@example.com', 'wrong password!')).status).toBe(401);
    expect((await login('LOCK@example.com', PASSWORD)).status).toBe(200);

    for (let i = 0; i < 5; i++)
      expect((await login('lock@example.com', 'wrong password!')).status).toBe(401);
    const blocked = await login('lock@example.com', PASSWORD);
    expect(blocked.status).toBe(429);
    expect(((await blocked.json()) as { error: string }).error).toBe(
      'Too many attempts. Try again in 15 minutes.'
    );
    // Eleven deliberately slow password hashes; the full suite runs in parallel.
  }, 30_000);
});

describe('closed sign-up', () => {
  it('lets the first account in, then refuses with 403', async () => {
    await build({ allowSignup: false });
    expect(await (await app.request('/api/auth/config')).json()).toEqual({
      signupOpen: true,
      passwordResetByEmail: false,
    });

    await signUp('owner@example.com');

    expect(await (await app.request('/api/auth/config')).json()).toEqual({
      signupOpen: false,
      passwordResetByEmail: false,
    });
    const res = await app.request('/api/auth/signup', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: 'second@example.com', name: 'S', password: PASSWORD }),
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: 'Sign-up is closed on this server. Ask the owner for an account.',
    });
  });
});

describe('security headers', () => {
  it('sets CSP, frame and sniffing protection, and no HSTS over http', async () => {
    const res = await app.request('/api/health');
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('strict-transport-security')).toBeNull();
  });

  /** One CSP directive's sources, e.g. sources(csp, 'img-src'). */
  function sources(csp: string, directive: string): string[] {
    const found = csp
      .split(';')
      .map((part) => part.trim().split(/\s+/))
      .find(([name]) => name === directive);
    return found ? found.slice(1) : [];
  }

  async function cspHeader(): Promise<string> {
    return (await app.request('/api/health')).headers.get('content-security-policy') ?? '';
  }

  it('allows only the exact CDN package paths OCR and QR scanning load', async () => {
    const csp = await cspHeader();

    expect(sources(csp, 'script-src')).toEqual([
      "'self'",
      "'wasm-unsafe-eval'",
      TESSERACT_WORKER_OPTIONS.workerPath,
      TESSERACT_WORKER_OPTIONS.corePath,
    ]);
    expect(sources(csp, 'worker-src')).toEqual([
      "'self'",
      'blob:',
      TESSERACT_WORKER_OPTIONS.workerPath,
    ]);
    expect(sources(csp, 'connect-src')).toEqual([
      "'self'",
      `${TESSERACT_WORKER_OPTIONS.langPath}/`,
      `${ZXING_WASM_BASE}reader/`,
    ]);
  });

  it('never allows the whole CDN host or any https: source', async () => {
    const csp = await cspHeader();
    for (const directive of csp.split(';')) {
      const [, ...values] = directive.trim().split(/\s+/);
      expect(values).not.toContain('https://cdn.jsdelivr.net');
      expect(values).not.toContain('https://cdn.jsdelivr.net/');
      expect(values).not.toContain('https:');
    }
  });

  it('limits images to the app, data: and blob:', async () => {
    expect(sources(await cspHeader(), 'img-src')).toEqual(["'self'", 'data:', 'blob:']);
  });

  it('pins the CDN paths to the installed package versions', () => {
    const installed = (name: string): string =>
      JSON.parse(readFileSync(resolve('node_modules', name, 'package.json'), 'utf8')).version;

    // A dependency bump without updating ocrAssets.ts and the CSP fails here,
    // not in a user's browser.
    expect(installed('tesseract.js')).toBe(TESSERACT_VERSION);
    expect(installed('tesseract.js-core')).toBe(TESSERACT_CORE_VERSION);
    expect(installed('zxing-wasm')).toBe(ZXING_WASM_VERSION);
  });

  it('sends HSTS when cookies are secure', async () => {
    await build({ secureCookies: true });
    const res = await app.request('/api/health');
    expect(res.headers.get('strict-transport-security')).toContain('max-age=');
  });
});

describe('body limit', () => {
  it('refuses an oversized auth body with 413', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: 'a@example.com', password: 'x'.repeat(2 * 1024 * 1024) }),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'That request is too large.' });
  });

  it('allows a multi-megabyte photo record into a collection', async () => {
    const { cookie } = await signUp('photo@example.com');
    const orgId = await createOrg(cookie, 'Studio');
    const item = await app.request(`/api/orgs/${orgId}/items`, {
      method: 'POST',
      headers: { ...JSON_HEADERS, cookie },
      body: JSON.stringify({ id: 'item-1', name: 'Trumpet' }),
    });
    expect(item.status).toBe(201);
    const res = await app.request(`/api/orgs/${orgId}/photos`, {
      method: 'POST',
      headers: { ...JSON_HEADERS, cookie },
      body: JSON.stringify({
        itemId: 'item-1',
        fileUrl: `data:image/png;base64,${'A'.repeat(3 * 1024 * 1024)}`,
        takenAt: '2026-01-01T00:00:00.000Z',
      }),
    });
    expect(res.status).toBe(201);
  });
});

describe('csrf', () => {
  it('refuses a cross-origin text/plain POST', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'text/plain', origin: 'https://evil.example' },
      body: JSON.stringify({ email: 'a@example.com', password: PASSWORD }),
    });
    expect(res.status).toBe(403);
  });

  it('accepts a same-origin form-type request', async () => {
    const res = await app.request('/api/auth/logout', {
      method: 'POST',
      headers: { 'content-type': 'text/plain', origin: 'http://localhost' },
    });
    expect(res.status).toBe(200);
  });
});

describe('DELETE /api/auth/me', () => {
  it('needs a session', async () => {
    expect((await deleteAccount('', PASSWORD)).status).toBe(401);
  });

  it('refuses a wrong or missing password with 403', async () => {
    const { cookie } = await signUp('me@example.com');
    expect((await deleteAccount(cookie, 'not my password')).status).toBe(403);
    const res = await deleteAccount(cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Your password is incorrect.' });
  });

  it('deletes the user, their sessions and their solo properties', async () => {
    const { cookie, id } = await signUp('gone@example.com');
    const orgId = await createOrg(cookie, 'Solo shed');

    const res = await deleteAccount(cookie, PASSWORD);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');

    expect((await app.request('/api/auth/me', { headers: { cookie } })).status).toBe(401);
    expect((await login('gone@example.com', PASSWORD)).status).toBe(401);
    expect(await db.select().from(sessions).where(eq(sessions.userId, id))).toEqual([]);
    expect(await db.select().from(organizations).where(eq(organizations.id, orgId))).toEqual([]);
    expect(await db.select().from(memberships).where(eq(memberships.userId, id))).toEqual([]);
  });

  it('refuses with 409 when the user is the only admin of a shared property', async () => {
    const owner = await signUp('owner@example.com');
    const guest = await signUp('guest@example.com');
    const orgId = await createOrg(owner.cookie, 'Shared hall');
    await db.insert(memberships).values({
      id: 'm-guest',
      userId: guest.id,
      organizationId: orgId,
      role: 'VIEWER',
    });

    const res = await deleteAccount(owner.cookie, PASSWORD);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error:
        'You are the only admin of Shared hall. Make someone else an admin or delete the property first.',
    });
    expect((await app.request('/api/auth/me', { headers: { cookie: owner.cookie } })).status).toBe(
      200
    );
  });

  it('leaves a shared property alone when another admin remains', async () => {
    const owner = await signUp('owner@example.com');
    const coAdmin = await signUp('co@example.com');
    const orgId = await createOrg(owner.cookie, 'Shared hall');
    await db.insert(memberships).values({
      id: 'm-co',
      userId: coAdmin.id,
      organizationId: orgId,
      role: 'ADMIN',
    });

    expect((await deleteAccount(owner.cookie, PASSWORD)).status).toBe(200);
    expect(await db.select().from(organizations).where(eq(organizations.id, orgId))).toHaveLength(
      1
    );
  });

  it('rolls everything back when a delete fails partway', async () => {
    const { cookie, id } = await signUp('half@example.com');
    const orgId = await createOrg(cookie, 'Half shed');
    // The solo property is deleted first; then the user row refuses to go.
    await client.execute(
      "CREATE TRIGGER block_user_delete BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT, 'boom'); END"
    );

    const res = await deleteAccount(cookie, PASSWORD);
    expect(res.status).toBe(500);

    expect(await db.select().from(users).where(eq(users.id, id))).toHaveLength(1);
    expect(await db.select().from(organizations).where(eq(organizations.id, orgId))).toHaveLength(
      1
    );
    expect(await db.select().from(memberships).where(eq(memberships.userId, id))).toHaveLength(1);
    expect((await app.request('/api/auth/me', { headers: { cookie } })).status).toBe(200);
  });
});

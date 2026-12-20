import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createApp, type AppOptions } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import { limitConcurrency, ServerBusyError, verifyPassword } from '../../server/auth/password';
import { RateLimiter } from '../../server/auth/rateLimit';

/**
 * Password spraying, forwarded-for spoofing, the hashing concurrency cap and
 * limiter memory. Real scrypt takes about a second, so the hash is swapped for
 * a fast fake here; tests/server/auth.test.ts covers the real one.
 */
vi.mock('../../server/auth/password', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/auth/password')>();
  return {
    ...actual,
    hashPassword: vi.fn(async (password: string) => `fake$${password}`),
    verifyPassword: vi.fn(
      async (password: string, stored: string) => stored === `fake$${password}`
    ),
  };
});

const PASSWORD = 'correct horse battery staple';
const JSON_HEADERS = { 'content-type': 'application/json' };

let db: Database;
let app: ReturnType<typeof createApp>;

async function build(options: Partial<AppOptions> = {}) {
  const created = createDatabase(':memory:');
  await migrate(created.client);
  db = created.db;
  app = createApp({ db, ...options });
}

beforeEach(async () => {
  vi.mocked(verifyPassword).mockClear();
  await build({ trustProxy: true });
});

const login = (email: string, password: string, forwardedFor?: string) =>
  app.request('/api/auth/login', {
    method: 'POST',
    headers: forwardedFor ? { ...JSON_HEADERS, 'x-forwarded-for': forwardedFor } : JSON_HEADERS,
    body: JSON.stringify({ email, password }),
  });

async function signUp(email: string): Promise<void> {
  const res = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: { ...JSON_HEADERS, 'x-forwarded-for': '198.51.100.250' },
    body: JSON.stringify({ email, name: email, password: PASSWORD }),
  });
  expect(res.status).toBe(201);
}

describe('password spraying', () => {
  it('locks an IP out after 20 failures across different emails', async () => {
    await signUp('real@example.com');
    const ip = '203.0.113.7';

    for (let i = 0; i < 20; i++) {
      expect((await login(`victim${i}@example.com`, 'Spring2026!!', ip)).status).toBe(401);
    }

    // A fresh email, even with the right password, is refused before any hashing.
    const callsBefore = vi.mocked(verifyPassword).mock.calls.length;
    const blocked = await login('real@example.com', PASSWORD, ip);
    expect(blocked.status).toBe(429);
    expect(((await blocked.json()) as { error: string }).error).toBe(
      'Too many attempts. Try again in 15 minutes.'
    );
    expect(blocked.headers.get('retry-after')).toBe(String(15 * 60));
    expect(vi.mocked(verifyPassword).mock.calls.length).toBe(callsBefore);

    // Another address is unaffected.
    expect((await login('real@example.com', PASSWORD, '203.0.113.8')).status).toBe(200);
  });

  it('keeps the per-email limit too', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login('one@example.com', 'wrong password!', '203.0.113.7')).status).toBe(401);
    }
    expect((await login('one@example.com', 'wrong password!', '203.0.113.7')).status).toBe(429);
    expect((await login('two@example.com', 'wrong password!', '203.0.113.7')).status).toBe(401);
  });

  it('a successful login does not reset the per-IP failure count', async () => {
    await signUp('mine@example.com');
    const ip = '203.0.113.7';
    for (let i = 0; i < 19; i++) await login(`victim${i}@example.com`, 'Spring2026!!', ip);
    expect((await login('mine@example.com', PASSWORD, ip)).status).toBe(200);
    await login('victim19@example.com', 'Spring2026!!', ip);
    expect((await login('victim20@example.com', 'Spring2026!!', ip)).status).toBe(429);
  });
});

describe('X-Forwarded-For with TRUST_PROXY', () => {
  it('rotating the client-controlled leftmost entries cannot evade the lock', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await login('lock@example.com', 'wrong password!', `10.0.0.${i}, 203.0.113.9`);
      expect(res.status).toBe(401);
    }
    const res = await login('lock@example.com', 'wrong password!', '10.9.9.9, 203.0.113.9');
    expect(res.status).toBe(429);
  });

  it('keys on the rightmost entry, the one the trusted proxy appended', async () => {
    for (let i = 0; i < 5; i++) {
      await login('lock@example.com', 'wrong password!', `198.51.100.1, 203.0.113.${i}`);
    }
    // Same spoofed leftmost value, but a different real address: not locked.
    expect(
      (await login('lock@example.com', 'wrong password!', '198.51.100.1, 203.0.113.99')).status
    ).toBe(401);
  });

  it('still works with the single value our nginx sets', async () => {
    for (let i = 0; i < 5; i++) await login('lock@example.com', 'wrong password!', '203.0.113.9');
    expect((await login('lock@example.com', 'wrong password!', '203.0.113.9')).status).toBe(429);
    expect((await login('lock@example.com', 'wrong password!', '203.0.113.10')).status).toBe(401);
  });

  it('ignores the header entirely when the proxy is not trusted', async () => {
    await build({ trustProxy: false });
    for (let i = 0; i < 5; i++) {
      await login('lock@example.com', 'wrong password!', `203.0.113.${i}`);
    }
    expect((await login('lock@example.com', 'wrong password!', '203.0.113.200')).status).toBe(429);
  });
});

describe('server busy', () => {
  it('answers 503 with a retry hint when the hashing queue is full', async () => {
    vi.mocked(verifyPassword).mockRejectedValueOnce(new ServerBusyError());
    const res = await login('anyone@example.com', 'whatever password', '203.0.113.7');
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('5');
    expect(await res.json()).toEqual({ error: 'The server is busy. Try again in a moment.' });
  });
});

/** A promise the test resolves by hand, standing in for a slow scrypt. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('limitConcurrency', () => {
  it('runs at most `max` tasks at once and queues the rest in order', async () => {
    const run = limitConcurrency(2, 10);
    const [g0, g1, g2, g3] = [deferred(), deferred(), deferred(), deferred()] as const;
    const started: number[] = [];
    const finished = [g0, g1, g2, g3].map((gate, i) =>
      run(async () => {
        started.push(i);
        await gate.promise;
        return i;
      })
    );

    await tick();
    expect(started).toEqual([0, 1]);

    g1.resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);

    g0.resolve();
    g2.resolve();
    g3.resolve();
    expect(await Promise.all(finished)).toEqual([0, 1, 2, 3]);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('fails fast with ServerBusyError once the queue is full', async () => {
    const run = limitConcurrency(1, 2);
    const gate = deferred();
    const held = [run(() => gate.promise), run(() => gate.promise), run(() => gate.promise)];

    await expect(run(() => gate.promise)).rejects.toBeInstanceOf(ServerBusyError);
    await expect(run(() => gate.promise)).rejects.toThrow(
      'The server is busy. Try again in a moment.'
    );

    gate.resolve();
    await Promise.all(held);
    // Capacity comes back once the work drains.
    await expect(run(async () => 'ok')).resolves.toBe('ok');
  });

  it('releases the slot when a task throws', async () => {
    const run = limitConcurrency(1, 0);
    await expect(run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(run(async () => 'next')).resolves.toBe('next');
  });
});

describe('RateLimiter memory cap', () => {
  it('evicts the oldest live keys once at the cap', () => {
    let now = 0;
    const limiter = new RateLimiter(1, 1000, () => now, 3);
    for (const key of ['a', 'b', 'c', 'd']) limiter.hit(key);

    expect(limiter.retryAfterMs('a')).toBe(0);
    for (const key of ['b', 'c', 'd']) expect(limiter.retryAfterMs(key)).toBe(1000);

    now = 1;
    limiter.hit('e');
    expect(limiter.retryAfterMs('b')).toBe(0);
    for (const key of ['c', 'd', 'e']) expect(limiter.retryAfterMs(key)).toBeGreaterThan(0);
  });

  it('drops expired keys before evicting live ones', () => {
    let now = 0;
    const limiter = new RateLimiter(1, 1000, () => now, 3);
    limiter.hit('old');
    now = 900;
    limiter.hit('live1');
    limiter.hit('live2');
    now = 1000; // 'old' has expired
    limiter.hit('new');
    for (const key of ['live1', 'live2', 'new'])
      expect(limiter.retryAfterMs(key)).toBeGreaterThan(0);
  });

  it('stays bounded under a spray of distinct keys', () => {
    const limiter = new RateLimiter(1, 60_000, () => 0, 100);
    for (let i = 0; i < 10_000; i++) limiter.hit(`ip-${i}`);
    const size = (limiter as unknown as { windows: Map<string, unknown> }).windows.size;
    expect(size).toBeLessThanOrEqual(100);
    expect(limiter.retryAfterMs('ip-9999')).toBe(60_000);
    expect(limiter.retryAfterMs('ip-0')).toBe(0);
  });
});

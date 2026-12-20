import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

/**
 * promisify() collapses scrypt to its three-argument overload and drops the
 * options object, so the cost parameters would be silently ignored. Wrapping it
 * by hand keeps them typed.
 */
function scrypt(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return hashing(
    () =>
      new Promise((resolve, reject) => {
        scryptCallback(password, salt, keylen, options, (error, derived) => {
          if (error) reject(error);
          else resolve(derived);
        });
      })
  );
}

export class ServerBusyError extends Error {
  constructor() {
    super('The server is busy. Try again in a moment.');
  }
}

/**
 * Run at most `max` tasks at once, queue up to `maxWaiting` more, and refuse
 * the rest with ServerBusyError instead of letting the queue grow unbounded.
 */
export function limitConcurrency(max: number, maxWaiting: number) {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (running < max) running++;
    else if (waiting.length >= maxWaiting) throw new ServerBusyError();
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      // Hand the slot straight to the next waiter, or give it back.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

// Each hash is ~1 s of CPU and ~128 MiB, and unknown accounts hash too (for
// constant time), so a burst of logins could otherwise exhaust the host. Four
// matches libuv's default thread pool, where scrypt runs anyway.
const hashing = limitConcurrency(4, 32);

/**
 * Password hashing.
 *
 * scrypt from Node's own crypto, not Argon2id as the architecture document
 * originally said. Argon2 is the stronger first choice on paper, but every
 * Node binding for it is a native module, and this project's whole pitch to
 * self-hosters is that running it is easy. scrypt is OWASP's named second
 * choice, is memory-hard, and ships in the standard library — no compiler, no
 * prebuilt-binary roulette on someone's NAS.
 *
 * Parameters follow the OWASP cheat sheet: N=2^17, r=8, p=1.
 *
 * Note that this replaces, and cannot migrate, the browser-side PBKDF2 hashes
 * from the local-only tier. Those were never a server credential. Local
 * accounts re-register.
 */

const N = 2 ** 17;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 32;

// scrypt needs memory roughly 128 * N * r bytes; Node's default cap is lower.
const MAX_MEMORY = 256 * N * R;

const PREFIX = 'scrypt';

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, {
    N,
    r: R,
    p: P,
    maxmem: MAX_MEMORY,
  });

  // Self-describing, so the parameters can change without stranding old hashes.
  return [PREFIX, N, R, P, salt.toString('base64'), derived.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== PREFIX) return false;

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) return false;

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4]!, 'base64');
    expected = Buffer.from(parts[5]!, 'base64');
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length === 0) return false;

  const derived = await scrypt(password.normalize('NFKC'), salt, expected.length, {
    N: n,
    r,
    p,
    maxmem: 256 * n * r,
  });

  // Constant time, so a wrong password cannot be narrowed down by timing.
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

/** True when a stored hash used weaker parameters than we now require. */
export function needsRehash(stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== PREFIX) return true;
  return Number(parts[1]) < N || Number(parts[2]) < R || Number(parts[3]) < P;
}

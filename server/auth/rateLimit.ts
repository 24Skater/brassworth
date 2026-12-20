/**
 * A fixed-window attempt counter, keyed by whatever the caller chooses (an IP,
 * an IP plus an email, a user id).
 *
 * shortcut: per-process memory, resets on restart; move to the DB if we ever run more than one instance
 */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000
  ) {}

  /** Milliseconds until the key may try again, or 0 when it is not blocked. */
  retryAfterMs(key: string): number {
    const entry = this.windows.get(key);
    if (!entry || entry.resetAt <= this.now()) return 0;
    return entry.count >= this.limit ? entry.resetAt - this.now() : 0;
  }

  hit(key: string): void {
    const now = this.now();
    const entry = this.windows.get(key);
    if (entry && entry.resetAt > now) {
      this.windows.set(key, { count: entry.count + 1, resetAt: entry.resetAt });
    } else {
      this.sweep(now);
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
    }
  }

  clear(key: string): void {
    this.windows.delete(key);
  }

  /**
   * Drop expired windows, then the oldest live ones, so a spray of distinct keys
   * cannot grow the map past maxKeys. Map iteration is insertion order.
   */
  private sweep(now: number): void {
    if (this.windows.size < this.maxKeys) return;
    for (const [key, entry] of this.windows) {
      if (entry.resetAt <= now) this.windows.delete(key);
    }
    for (const key of this.windows.keys()) {
      if (this.windows.size < this.maxKeys) break;
      this.windows.delete(key);
    }
  }
}

export const MINUTE = 60 * 1000;

export function tooManyAttemptsMessage(retryAfterMs: number): string {
  return `Too many attempts. Try again in ${Math.max(1, Math.ceil(retryAfterMs / MINUTE))} minutes.`;
}

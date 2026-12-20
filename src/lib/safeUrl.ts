/**
 * A stored URL the app is willing to put in an href: http(s) only, so a
 * `javascript:` or `data:` value from a backup or another client never runs.
 */
export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2000) return undefined;
  try {
    const { protocol } = new URL(value.trim());
    return protocol === 'https:' || protocol === 'http:' ? value.trim() : undefined;
  } catch {
    return undefined;
  }
}

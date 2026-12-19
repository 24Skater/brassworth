import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

/**
 * Fetching other people's pages without becoming a way into the operator's own
 * network.
 *
 * The price checker fetches addresses that users typed. Without these checks,
 * a wishlist entry pointing at http://192.168.1.1/ or the cloud metadata
 * address would have the server fetch it on the user's behalf (SSRF). So:
 * https only, every host resolved and refused if any address is private, every
 * redirect re-checked by hand, and the body read with a hard cap.
 *
 * shortcut: the host is checked and then fetched, so a hostile DNS server could
 * answer differently the second time (rebinding); pin the checked address with
 * an undici Agent's connect.lookup if the price checker is ever exposed widely.
 */

export type LookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export class UnsafeUrlError extends Error {}

const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, including cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved and broadcast
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b:1::', 48], // local NAT64
  ['100::', 64], // discard
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv6');
}

/** IPv4 hidden inside an IPv6 address (::ffff:a.b.c.d or the NAT64 prefix), if any. */
function embeddedIPv4(address: string): string | null {
  const lower = address.toLowerCase();
  const dotted = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return dotted[1]!;
  const hex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!hex) return null;
  const n = (parseInt(hex[1]!, 16) << 16) | parseInt(hex[2]!, 16);
  return [24, 16, 8, 0].map((shift) => (n >>> shift) & 255).join('.');
}

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return BLOCKED.check(address, 'ipv4');
  if (family === 6) {
    const v4 = embeddedIPv4(address);
    if (v4) return BLOCKED.check(v4, 'ipv4');
    return BLOCKED.check(address, 'ipv6');
  }
  return true; // Not an address at all: refuse rather than guess.
}

const defaultLookup: LookupFn = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

/** Throws UnsafeUrlError unless the URL is https and every address it resolves to is public. */
export async function assertPublicUrl(url: URL, lookup: LookupFn = defaultLookup): Promise<void> {
  if (url.protocol !== 'https:') throw new UnsafeUrlError('Only https addresses are checked.');
  if (url.username || url.password) {
    throw new UnsafeUrlError('Addresses with a username or password are not checked.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host)).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new UnsafeUrlError('That address points at a private network.');
  }
}

export interface SafeFetchOptions {
  fetchImpl: typeof fetch;
  lookup?: LookupFn;
  maxRedirects?: number;
}

/** fetch() that re-checks every hop. Redirects are followed by hand, never by fetch. */
export async function safeFetch(
  rawUrl: string,
  init: RequestInit,
  { fetchImpl, lookup, maxRedirects = 3 }: SafeFetchOptions
): Promise<Response> {
  let url = new URL(rawUrl);

  for (let hop = 0; ; hop++) {
    await assertPublicUrl(url, lookup);
    const response = await fetchImpl(url.href, { ...init, redirect: 'manual' });

    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) return response;
    if (hop >= maxRedirects) throw new UnsafeUrlError('Too many redirects.');
    url = new URL(location, url);
  }
}

/** Read at most maxBytes of a body as text, cancelling the rest of the download. */
export async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let received = 0;

  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    const room = maxBytes - received;
    const chunk = value.byteLength > room ? value.subarray(0, room) : value;
    received += chunk.byteLength;
    text += decoder.decode(chunk, { stream: true });
  }

  await reader.cancel();
  return text + decoder.decode();
}

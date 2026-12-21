import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  createSecretBox,
  dataDirFromDatabaseUrl,
  keyFromAppSecret,
  loadSecretKey,
} from '../../server/auth/secretBox';

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'brassworth-key-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('createSecretBox', () => {
  const box = createSecretBox(randomBytes(32));

  it('round-trips text, including empty and non-ASCII', () => {
    for (const text of ['smtp-password', '', 'pässwörd ✓ 鍵']) {
      expect(box.open(box.seal(text))).toBe(text);
    }
  });

  it('never stores the plaintext and uses a fresh IV each time', () => {
    const first = box.seal('hunter2hunter2');
    const second = box.seal('hunter2hunter2');
    expect(first).not.toContain('hunter2');
    expect(first).not.toBe(second);
    expect(first.startsWith('v1.')).toBe(true);
  });

  it('refuses a value sealed with another key', () => {
    const other = createSecretBox(randomBytes(32));
    expect(() => box.open(other.seal('secret'))).toThrow();
  });

  it('refuses a tampered value', () => {
    const [prefix, iv, tag, data] = box.seal('secret value').split('.');
    const flipped = Buffer.from(data ?? '', 'base64url');
    flipped.writeUInt8(flipped.readUInt8(0) ^ 1, 0);
    expect(() => box.open([prefix, iv, tag, flipped.toString('base64url')].join('.'))).toThrow();
  });

  it('refuses something that is not a sealed value', () => {
    expect(() => box.open('plain text')).toThrow('not in a format');
    expect(() => box.open('v2.a.b.c')).toThrow('not in a format');
  });

  it('needs a 32-byte key', () => {
    expect(() => createSecretBox(randomBytes(16))).toThrow('32 bytes');
  });
});

describe('keyFromAppSecret', () => {
  it('derives the same 32-byte key from the same secret', () => {
    const secret = 'a'.repeat(32);
    expect(keyFromAppSecret(secret)).toEqual(keyFromAppSecret(secret));
    expect(keyFromAppSecret(secret)).toHaveLength(32);
  });

  it('refuses a short secret', () => {
    expect(() => keyFromAppSecret('short')).toThrow('at least 32');
  });
});

describe('dataDirFromDatabaseUrl', () => {
  it('finds the folder of a file database', () => {
    expect(dataDirFromDatabaseUrl('file:/app/data/brassworth.db')).toBe('/app/data');
    expect(dataDirFromDatabaseUrl('file:./data/brassworth.db')).toBe('./data');
  });

  it('has none for memory and remote databases', () => {
    expect(dataDirFromDatabaseUrl('file::memory:')).toBeNull();
    expect(dataDirFromDatabaseUrl(':memory:')).toBeNull();
    expect(dataDirFromDatabaseUrl('libsql://db.example')).toBeNull();
  });
});

describe('loadSecretKey', () => {
  it('prefers APP_SECRET and writes no file', () => {
    const dir = tempDir();
    const key = loadSecretKey('b'.repeat(40), dir);
    expect(key).toEqual(keyFromAppSecret('b'.repeat(40)));
    expect(() => statSync(join(dir, 'secret.key'))).toThrow();
  });

  it('creates secret.key once and reads the same key back', () => {
    const dir = join(tempDir(), 'nested');
    const first = loadSecretKey(undefined, dir);
    const second = loadSecretKey(undefined, dir);
    expect(first).toEqual(second);
    expect(readFileSync(join(dir, 'secret.key'), 'utf8')).toBe(first.toString('hex'));
  });

  it('refuses a damaged key file rather than replacing it', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'secret.key'), 'not-hex');
    expect(() => loadSecretKey(undefined, dir)).toThrow('not a valid key');
    expect(readFileSync(join(dir, 'secret.key'), 'utf8')).toBe('not-hex');
  });

  it('needs APP_SECRET when there is no data folder', () => {
    expect(() => loadSecretKey(undefined, null)).toThrow('Set APP_SECRET');
  });
});

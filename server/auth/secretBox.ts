import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Encrypts secrets kept in the database: the email provider's password and
 * each person's authenticator secret.
 *
 * The key comes from APP_SECRET when set. Otherwise a random key is written
 * once to secret.key beside the database. That file travels with every backup
 * of the data volume, so it only protects a copy of the database taken alone;
 * set APP_SECRET to keep the key elsewhere.
 */

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const MIN_APP_SECRET_LENGTH = 32;
const PREFIX = 'v1';

export function keyFromAppSecret(appSecret: string): Buffer {
  if (appSecret.length < MIN_APP_SECRET_LENGTH) {
    throw new Error(`APP_SECRET must be at least ${MIN_APP_SECRET_LENGTH} characters.`);
  }
  return createHash('sha256').update(appSecret, 'utf8').digest();
}

/** The folder a file: database URL lives in, or null for :memory: and remote URLs. */
export function dataDirFromDatabaseUrl(url: string): string | null {
  if (!url.startsWith('file:')) return null;
  const path = url.slice('file:'.length);
  return path && path !== ':memory:' ? dirname(path) : null;
}

/** APP_SECRET if set, else secret.key in dataDir, created on first start. */
export function loadSecretKey(appSecret: string | undefined, dataDir: string | null): Buffer {
  if (appSecret) return keyFromAppSecret(appSecret);
  if (!dataDir) {
    throw new Error('Set APP_SECRET: there is no data folder to keep a key file in.');
  }

  const file = join(dataDir, 'secret.key');
  if (existsSync(file)) {
    const key = Buffer.from(readFileSync(file, 'utf8').trim(), 'hex');
    if (key.length !== 32) throw new Error(`${file} is not a valid key. Restore it from a backup.`);
    return key;
  }

  mkdirSync(dataDir, { recursive: true });
  const key = randomBytes(32);
  // wx: never overwrite a key another process wrote first.
  writeFileSync(file, key.toString('hex'), { flag: 'wx', mode: 0o600 });
  chmodSync(file, 0o600);
  return key;
}

export interface SecretBox {
  seal(plaintext: string): string;
  /** Throws when the value was sealed with another key or was altered. */
  open(sealed: string): string;
}

export function createSecretBox(key: Buffer): SecretBox {
  if (key.length !== 32) throw new Error('The secret key must be 32 bytes.');

  return {
    seal(plaintext) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, key, iv);
      const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const parts = [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'));
      return [PREFIX, ...parts].join('.');
    },
    open(sealed) {
      const [prefix, iv, tag, data] = sealed.split('.');
      if (prefix !== PREFIX || !iv || !tag || data === undefined) {
        throw new Error('That secret is not in a format this server can read.');
      }
      const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(data, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    },
  };
}

import { describe, it, expect } from 'vitest';
import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  hotp,
  otpauthUrl,
  STEP_SECONDS,
  timeStep,
  totp,
  verifyTotp,
} from '../../server/auth/totp';
import {
  BACKUP_CODE_COUNT,
  generateBackupCodes,
  hashBackupCode,
  MfaChallenges,
} from '../../server/auth/mfa';

const RFC_SECRET = Buffer.from('12345678901234567890', 'ascii');

describe('base32 (RFC 4648 section 10 vectors)', () => {
  const vectors: Array<[string, string]> = [
    ['', ''],
    ['f', 'MY======'],
    ['fo', 'MZXQ===='],
    ['foo', 'MZXW6==='],
    ['foob', 'MZXW6YQ='],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI======'],
  ];

  it.each(vectors)('encodes %j as %s without padding', (plain, encoded) => {
    expect(base32Encode(Buffer.from(plain))).toBe(encoded.replace(/=/g, ''));
  });

  it.each(vectors)('decodes %j from %s with or without padding', (plain, encoded) => {
    expect(base32Decode(encoded).toString()).toBe(plain);
    expect(base32Decode(encoded.replace(/=/g, '')).toString()).toBe(plain);
  });

  it('accepts lowercase and spaces, as a key typed by hand', () => {
    expect(base32Decode('mzxw 6ytb oi').toString()).toBe('foobar');
  });

  it('refuses characters outside the alphabet', () => {
    expect(() => base32Decode('MZXW1')).toThrow(/base32/);
    expect(() => base32Decode('MZXW0')).toThrow(/base32/);
  });

  it('round-trips random secrets', () => {
    for (let i = 0; i < 20; i++) {
      const secret = generateTotpSecret();
      expect(base32Encode(base32Decode(secret))).toBe(secret);
    }
  });
});

describe('TOTP (RFC 6238 appendix B, SHA-1)', () => {
  const vectors: Array<[number, string]> = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ];

  it.each(vectors)('at T=%i the 8-digit code is %s', (seconds, expected) => {
    expect(totp(RFC_SECRET, seconds * 1000, 8)).toBe(expected);
  });

  it('six digits are the last six of the same value', () => {
    for (const [seconds, expected] of vectors) {
      expect(totp(RFC_SECRET, seconds * 1000)).toBe(expected.slice(2));
    }
  });

  it('matches the RFC 4226 appendix D HOTP values', () => {
    const expected = ['755224', '287082', '359152', '969429', '338314'];
    expected.forEach((code, counter) => expect(hotp(RFC_SECRET, counter)).toBe(code));
  });

  it('steps every 30 seconds', () => {
    expect(STEP_SECONDS).toBe(30);
    expect(timeStep(29_999)).toBe(0);
    expect(timeStep(30_000)).toBe(1);
  });
});

describe('verifyTotp', () => {
  const secret = base32Encode(RFC_SECRET);
  const now = 1_700_000_000_000;
  const step = timeStep(now);
  const codeAt = (s: number) => hotp(RFC_SECRET, s);

  it('accepts the current code and returns its step', () => {
    expect(verifyTotp(secret, codeAt(step), now)).toBe(step);
  });

  it('accepts one step either side for clock drift', () => {
    expect(verifyTotp(secret, codeAt(step - 1), now)).toBe(step - 1);
    expect(verifyTotp(secret, codeAt(step + 1), now)).toBe(step + 1);
  });

  it('refuses two steps away', () => {
    expect(verifyTotp(secret, codeAt(step - 2), now)).toBeNull();
    expect(verifyTotp(secret, codeAt(step + 2), now)).toBeNull();
  });

  it('refuses a code whose step is at or before the last accepted one', () => {
    expect(verifyTotp(secret, codeAt(step), now, step)).toBeNull();
    expect(verifyTotp(secret, codeAt(step - 1), now, step - 1)).toBeNull();
    expect(verifyTotp(secret, codeAt(step + 1), now, step)).toBe(step + 1);
  });

  it('refuses anything that is not six digits', () => {
    for (const code of ['', '12345', '1234567', 'abcdef', `${codeAt(step)} `]) {
      expect(verifyTotp(secret, code, now)).toBeNull();
    }
  });
});

describe('otpauthUrl', () => {
  it('describes the standard profile authenticator apps expect', () => {
    const url = new URL(otpauthUrl('someone+tag@example.com', 'ABCDEFGH'));
    expect(url.protocol).toBe('otpauth:');
    expect(url.host).toBe('totp');
    expect(decodeURIComponent(url.pathname)).toBe('/Brassworth:someone+tag@example.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      secret: 'ABCDEFGH',
      issuer: 'Brassworth',
      algorithm: 'SHA1',
      digits: '6',
      period: '30',
    });
  });

  it('uses a 20-byte secret', () => {
    expect(base32Decode(generateTotpSecret())).toHaveLength(20);
  });
});

describe('backup codes', () => {
  it('makes ten distinct codes from an unambiguous alphabet', () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(BACKUP_CODE_COUNT);
    expect(new Set(codes).size).toBe(BACKUP_CODE_COUNT);
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  });

  it('hashes the same code the same way however it is typed', () => {
    expect(hashBackupCode('abcde-fghjk')).toBe(hashBackupCode('ABCDEFGHJK'));
    expect(hashBackupCode(' ABCDE FGHJK ')).toBe(hashBackupCode('ABCDE-FGHJK'));
    expect(hashBackupCode('ABCDE-FGHJK')).not.toBe(hashBackupCode('ABCDE-FGHJM'));
  });
});

describe('MfaChallenges', () => {
  it('maps a token to its account until it expires after five minutes', () => {
    let now = 0;
    const challenges = new MfaChallenges(() => now);
    const token = challenges.issue('user-1');
    expect(challenges.userFor(token)).toBe('user-1');
    now = 5 * 60 * 1000 - 1;
    expect(challenges.userFor(token)).toBe('user-1');
    now = 5 * 60 * 1000;
    expect(challenges.userFor(token)).toBeNull();
  });

  it('forgets a burned token and never knows an invented one', () => {
    const challenges = new MfaChallenges();
    const token = challenges.issue('user-1');
    challenges.burn(token);
    expect(challenges.userFor(token)).toBeNull();
    expect(challenges.userFor('made-up')).toBeNull();
  });

  it('caps how many tokens it holds, dropping the oldest', () => {
    const challenges = new MfaChallenges(Date.now, 3);
    const first = challenges.issue('a');
    challenges.issue('b');
    challenges.issue('c');
    const fourth = challenges.issue('d');
    expect(challenges.size).toBe(3);
    expect(challenges.userFor(first)).toBeNull();
    expect(challenges.userFor(fourth)).toBe('d');
  });
});

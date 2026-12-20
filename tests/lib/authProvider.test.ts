import { describe, it, expect, beforeEach } from 'vitest';
import {
  LocalStorageAuthProvider,
  LocalStorageRoleProvider,
  PBKDF2_ITERATIONS,
} from '@/lib/auth/providers/localStorage';
import { parseReceiptText } from '@/lib/receipt/utils/textParser';

const PASSWORD = 'correct horse battery staple';
const SALT = '00112233445566778899aabbccddeeff';

/** The PBKDF2-SHA256 hex digest the provider stores, computed independently. */
async function pbkdf2Hex(password: string, saltHex: string, iterations: number): Promise<string> {
  const salt = new Uint8Array((saltHex.match(/../g) ?? []).map((b) => parseInt(b, 16)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

function storedUsers(): Array<{ email: string; passwordHash: string; passwordSalt: string }> {
  return JSON.parse(localStorage.getItem('brassworth_all_users') ?? '[]');
}

/** An account as an older build stored it: bare hex, 100,000 iterations. */
async function seedLegacyUser(email: string): Promise<void> {
  localStorage.setItem(
    'brassworth_all_users',
    JSON.stringify([
      {
        id: 'legacy-1',
        email,
        name: 'Legacy',
        createdAt: '2024-01-01T00:00:00.000Z',
        passwordHash: await pbkdf2Hex(PASSWORD, SALT, 100000),
        passwordSalt: SALT,
      },
    ])
  );
}

describe('LocalStorageAuthProvider', () => {
  let auth: LocalStorageAuthProvider;

  beforeEach(() => {
    localStorage.clear();
    auth = new LocalStorageAuthProvider();
  });

  describe('your account', () => {
    it('renames the signed-in user everywhere they are listed', async () => {
      await auth.signup('rename@example.com', PASSWORD, 'Old Name');

      const { user, error } = await auth.updateProfile('  New Name ');

      expect(error).toBeUndefined();
      expect(user?.name).toBe('New Name');
      expect(auth.getCurrentUser()?.name).toBe('New Name');
      expect(auth.listUsers().find((u) => u.email === 'rename@example.com')?.name).toBe('New Name');
    });

    it('refuses a blank name', async () => {
      await auth.signup('blank@example.com', PASSWORD, 'Keep Me');

      expect((await auth.updateProfile('   ')).error).toBeTruthy();
      expect(auth.getCurrentUser()?.name).toBe('Keep Me');
    });

    it('needs the current password before changing it', async () => {
      await auth.signup('guess@example.com', PASSWORD, 'Guess');

      const result = await auth.changePassword('wrong password here', 'another long passphrase 9');

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/current password/i);
    });

    it('signs in with the new password and not the old one', async () => {
      const next = 'another long passphrase 9';
      await auth.signup('change@example.com', PASSWORD, 'Change');

      expect(await auth.changePassword(PASSWORD, next)).toEqual({ success: true });
      await auth.logout();

      expect((await auth.login('change@example.com', PASSWORD)).user).toBeNull();
      expect((await auth.login('change@example.com', next)).user?.email).toBe('change@example.com');
    });

    it('refuses a weak new password', async () => {
      await auth.signup('weak2@example.com', PASSWORD, 'Weak');

      const result = await auth.changePassword(PASSWORD, 'short');

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/too weak/i);
    });

    it('will not delete the account without the right password', async () => {
      await auth.signup('keep@example.com', PASSWORD, 'Keep');

      const result = await auth.deleteAccount('wrong password here');

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/current password/i);
      expect(auth.getCurrentUser()?.email).toBe('keep@example.com');
    });

    it('deletes the account, its roles, and signs out, so it cannot sign in again', async () => {
      const { user } = await auth.signup('gone@example.com', PASSWORD, 'Gone');
      new LocalStorageRoleProvider().setUserRole(user!.id, 'org-1', 'ADMIN');

      expect(await auth.deleteAccount(PASSWORD)).toEqual({ success: true });

      expect(auth.getCurrentUser()).toBeNull();
      expect(auth.listUsers().some((u) => u.email === 'gone@example.com')).toBe(false);
      expect(new LocalStorageRoleProvider().getUserRole(user!.id, 'org-1')).toBeNull();
      expect((await auth.login('gone@example.com', PASSWORD)).user).toBeNull();
    });
  });

  describe('PBKDF2 iteration upgrade', () => {
    it('still signs in an account hashed with the old 100,000 iterations', async () => {
      await seedLegacyUser('legacy@example.com');

      const { user, error } = await auth.login('legacy@example.com', PASSWORD);

      expect(error).toBeUndefined();
      expect(user?.email).toBe('legacy@example.com');
    });

    it('rehashes an old account at 600,000 iterations on a successful sign-in', async () => {
      await seedLegacyUser('upgrade@example.com');

      await auth.login('upgrade@example.com', PASSWORD);

      const [stored] = storedUsers();
      expect(stored.passwordHash).toMatch(/^600000\$[0-9a-f]{64}$/);
      expect(stored.passwordSalt).not.toBe(SALT);
      await auth.logout();
      expect((await auth.login('upgrade@example.com', PASSWORD)).user?.email).toBe(
        'upgrade@example.com'
      );
    });

    it('rejects a wrong password against an old hash and leaves it untouched', async () => {
      await seedLegacyUser('wrong@example.com');
      const before = storedUsers()[0]?.passwordHash;

      expect((await auth.login('wrong@example.com', 'not the password at all')).user).toBeNull();
      expect(storedUsers()[0]?.passwordHash).toBe(before);
    });

    it('refuses a stored hash with a nonsense iteration count', async () => {
      await seedLegacyUser('broken@example.com');
      const users = storedUsers();
      localStorage.setItem(
        'brassworth_all_users',
        JSON.stringify([{ ...users[0], passwordHash: `abc$${users[0]?.passwordHash}` }])
      );

      expect((await auth.login('broken@example.com', PASSWORD)).user).toBeNull();
    });
  });

  describe('signup', () => {
    it('creates an account and signs it in', async () => {
      const { user, error } = await auth.signup('new@example.com', PASSWORD, 'New User');

      expect(error).toBeUndefined();
      expect(user?.email).toBe('new@example.com');
      expect(auth.getCurrentUser()?.email).toBe('new@example.com');
    });

    it('refuses a duplicate address', async () => {
      await auth.signup('dupe@example.com', PASSWORD, 'First');
      const second = await auth.signup('dupe@example.com', PASSWORD, 'Second');

      expect(second.user).toBeNull();
      expect(second.error).toBeTruthy();
    });

    it('refuses a password below the minimum length', async () => {
      const { user, error } = await auth.signup('weak@example.com', 'short', 'Weak');

      expect(user).toBeNull();
      expect(error).toMatch(/12 characters/i);
    });

    it('never stores the password in the clear', async () => {
      await auth.signup('secret@example.com', PASSWORD, 'Secret');

      const stored = localStorage.getItem('brassworth_all_users') ?? '';
      expect(stored).not.toContain(PASSWORD);
      expect(stored).toContain('passwordHash');
      expect(stored).toContain('passwordSalt');
    });

    it('hashes new passwords with 600,000 PBKDF2 iterations and records the count', async () => {
      await auth.signup('strong@example.com', PASSWORD, 'Strong');

      const [stored] = storedUsers();
      expect(PBKDF2_ITERATIONS).toBe(600000);
      expect(stored.passwordHash).toMatch(/^600000\$[0-9a-f]{64}$/);
      expect(stored.passwordHash.split('$')[1]).toBe(
        await pbkdf2Hex(PASSWORD, stored.passwordSalt, 600000)
      );
    });

    it('salts, so two accounts with the same password hash differently', async () => {
      await auth.signup('a@example.com', PASSWORD, 'A');
      await auth.signup('b@example.com', PASSWORD, 'B');

      const users = JSON.parse(localStorage.getItem('brassworth_all_users') ?? '[]');
      expect(users[0].passwordHash).not.toBe(users[1].passwordHash);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await auth.signup('user@example.com', PASSWORD, 'User');
      await auth.logout();
    });

    it('accepts the right password', async () => {
      const { user, error } = await auth.login('user@example.com', PASSWORD);

      expect(error).toBeUndefined();
      expect(user?.email).toBe('user@example.com');
    });

    it('rejects the wrong password', async () => {
      const { user, error } = await auth.login('user@example.com', 'wrong but long enough');

      expect(user).toBeNull();
      expect(error).toBeTruthy();
    });

    it('rejects an unknown account with the same message', async () => {
      const unknown = await auth.login('nobody@example.com', PASSWORD);
      const wrong = await auth.login('user@example.com', 'wrong but long enough');

      // Neither answer tells a caller whether the account exists.
      expect(unknown.error).toBe(wrong.error);
    });

    it('locks the account after repeated failures', async () => {
      for (let i = 0; i < 6; i += 1) {
        await auth.login('user@example.com', 'wrong but long enough');
      }

      const result = await auth.login('user@example.com', PASSWORD);
      expect(result.user).toBeNull();
      expect(result.error).toMatch(/locked/i);
    });

    it('keeps a longer session when asked to remember', async () => {
      await auth.login('user@example.com', PASSWORD, true);
      const remembered = auth.getSession();

      await auth.logout();
      await auth.login('user@example.com', PASSWORD, false);
      const short = auth.getSession();

      expect(Date.parse(remembered!.expiresAt)).toBeGreaterThan(Date.parse(short!.expiresAt));
      expect(remembered?.rememberMe).toBe(true);
    });
  });

  describe('sessions', () => {
    it('is invalid before anybody signs in', async () => {
      expect(await auth.validateSession()).toBe(false);
      expect(auth.getSession()).toBeNull();
    });

    it('is valid straight after signing up', async () => {
      await auth.signup('user@example.com', PASSWORD, 'User');
      expect(await auth.validateSession()).toBe(true);
    });

    it('is invalid once expired', async () => {
      await auth.signup('user@example.com', PASSWORD, 'User');

      const session = JSON.parse(localStorage.getItem('brassworth_session') ?? '{}');
      session.expiresAt = new Date(Date.now() - 1000).toISOString();
      localStorage.setItem('brassworth_session', JSON.stringify(session));

      expect(await auth.validateSession()).toBe(false);
    });

    it('extends a session on refresh', async () => {
      await auth.signup('user@example.com', PASSWORD, 'User');
      const before = auth.getSession()?.expiresAt;

      expect(await auth.refreshSession()).toBe(true);
      expect(Date.parse(auth.getSession()!.expiresAt)).toBeGreaterThanOrEqual(
        Date.parse(before ?? '')
      );
    });

    it('cannot refresh when nobody is signed in', async () => {
      expect(await auth.refreshSession()).toBe(false);
    });

    it('clears everything on logout', async () => {
      await auth.signup('user@example.com', PASSWORD, 'User');
      await auth.logout();

      expect(auth.getCurrentUser()).toBeNull();
      expect(auth.getSession()).toBeNull();
      expect(await auth.validateSession()).toBe(false);
    });
  });

  describe('people', () => {
    it('lists accounts without their credentials', async () => {
      await auth.signup('one@example.com', PASSWORD, 'One');
      await auth.signup('two@example.com', PASSWORD, 'Two');

      const users = auth.listUsers();
      expect(users).toHaveLength(2);
      expect(users[0]).not.toHaveProperty('passwordHash');
    });

    it('invites somebody into an organisation', async () => {
      const { user, error } = await auth.inviteUser(
        'invited@example.com',
        'Invited',
        'org-1',
        'MANAGER'
      );

      expect(error).toBeUndefined();
      expect(user?.email).toBe('invited@example.com');
    });

    it('refuses to invite an address that already exists', async () => {
      await auth.signup('taken@example.com', PASSWORD, 'Taken');
      const result = await auth.inviteUser('taken@example.com', 'Again', 'org-1', 'VIEWER');

      expect(result.user).toBeNull();
      expect(result.error).toBeTruthy();
    });

    it('gives an invited person a temporary password that actually signs in', async () => {
      const { temporaryPassword } = await auth.inviteUser(
        'new@example.com',
        'New',
        'org-1',
        'VIEWER'
      );

      expect(temporaryPassword?.length).toBeGreaterThanOrEqual(16);
      expect((await auth.login('new@example.com', temporaryPassword!)).user?.email).toBe(
        'new@example.com'
      );
    });

    it('resets another person so the new password works and the old one does not', async () => {
      await auth.signup('admin@example.com', PASSWORD, 'Admin');
      const invited = await auth.inviteUser('member@example.com', 'Member', 'org-1', 'VIEWER');

      const { temporaryPassword, error } = await auth.resetUserPassword(invited.user!.id);

      expect(error).toBeUndefined();
      expect(temporaryPassword).not.toBe(invited.temporaryPassword);
      await auth.logout();
      expect((await auth.login('member@example.com', invited.temporaryPassword!)).user).toBeNull();
      expect((await auth.login('member@example.com', temporaryPassword!)).user).not.toBeNull();
    });

    it('asks an invited person to choose their own password, then stops asking', async () => {
      const { temporaryPassword } = await auth.inviteUser(
        'fresh@example.com',
        'Fresh',
        'org-1',
        'VIEWER'
      );

      const { user } = await auth.login('fresh@example.com', temporaryPassword!);
      expect(user?.mustChangePassword).toBe(true);

      expect((await auth.changePassword(temporaryPassword!, temporaryPassword!)).error).toMatch(
        /different/i
      );
      expect(await auth.changePassword(temporaryPassword!, 'my own long passphrase 7')).toEqual({
        success: true,
      });
      expect(auth.getCurrentUser()?.mustChangePassword).toBe(false);
      await auth.logout();
      expect(
        (await auth.login('fresh@example.com', 'my own long passphrase 7')).user?.mustChangePassword
      ).toBe(false);
    });

    it('will not reset your own password from the user list', async () => {
      const { user } = await auth.signup('self@example.com', PASSWORD, 'Self');

      expect((await auth.resetUserPassword(user!.id)).error).toMatch(/settings/i);
    });

    it('removes somebody from an organisation', async () => {
      const { user } = await auth.inviteUser('bye@example.com', 'Bye', 'org-1', 'VIEWER');
      const result = await auth.removeUser(user!.id, 'org-1');

      expect(result.success).toBe(true);
    });
  });
});

describe('LocalStorageRoleProvider', () => {
  let roles: LocalStorageRoleProvider;

  beforeEach(() => {
    localStorage.clear();
    roles = new LocalStorageRoleProvider();
  });

  it('has no role until one is set', () => {
    expect(roles.getUserRole('u1', 'o1')).toBeNull();
  });

  it('stores and reads a role', () => {
    roles.setUserRole('u1', 'o1', 'ADMIN');
    expect(roles.getUserRole('u1', 'o1')).toBe('ADMIN');
  });

  it('keeps roles separate per organisation', () => {
    roles.setUserRole('u1', 'o1', 'ADMIN');
    roles.setUserRole('u1', 'o2', 'VIEWER');

    expect(roles.getUserRole('u1', 'o1')).toBe('ADMIN');
    expect(roles.getUserRole('u1', 'o2')).toBe('VIEWER');
  });

  it('updates in place rather than duplicating', () => {
    roles.setUserRole('u1', 'o1', 'VIEWER');
    roles.setUserRole('u1', 'o1', 'MANAGER');

    expect(roles.getUserRole('u1', 'o1')).toBe('MANAGER');
    expect(roles.getUserRolesInOrg('o1')).toHaveLength(1);
  });

  it('lists everybody in one organisation', () => {
    roles.setUserRole('u1', 'o1', 'ADMIN');
    roles.setUserRole('u2', 'o1', 'VIEWER');
    roles.setUserRole('u3', 'o2', 'VIEWER');

    expect(roles.getUserRolesInOrg('o1')).toHaveLength(2);
  });

  it('removes a role', () => {
    roles.setUserRole('u1', 'o1', 'ADMIN');
    roles.removeUserRole('u1', 'o1');

    expect(roles.getUserRole('u1', 'o1')).toBeNull();
  });
});

describe('parseReceiptText', () => {
  it('finds nothing in an empty receipt', () => {
    expect(parseReceiptText('').items).toHaveLength(0);
  });

  it('reads a line item and its price', () => {
    const receipt = parseReceiptText('HARDWARE STORE\nCordless Drill  199.99\n');

    expect(receipt.items).toHaveLength(1);
    expect(receipt.items[0]?.description).toContain('Cordless Drill');
    expect(receipt.items[0]?.lineTotal).toBe(199.99);
  });

  it('skips totals and tax lines', () => {
    const receipt = parseReceiptText('Drill  100.00\nSubtotal  100.00\nTax  8.00\nTotal  108.00\n');

    expect(receipt.items).toHaveLength(1);
    expect(receipt.items[0]?.description).toContain('Drill');
  });

  it('strips thousands separators from a price', () => {
    const receipt = parseReceiptText('Table Saw  1,299.00\n');
    expect(receipt.items[0]?.lineTotal).toBe(1299);
  });

  it('reads a quantity written before the x', () => {
    expect(parseReceiptText('2x Drill Bits  20.00\n').items[0]?.quantity).toBe(2);
  });

  it('reads a quantity written after the x', () => {
    expect(parseReceiptText('Drill Bits x3  30.00\n').items[0]?.quantity).toBe(3);
  });

  it('defaults to one when no quantity is given', () => {
    expect(parseReceiptText('Drill Bits  20.00\n').items[0]?.quantity).toBe(1);
  });

  it('divides the line total into a unit price', () => {
    const item = parseReceiptText('2x Drill Bits  20.00\n').items[0];

    expect(item?.unitPrice).toBe(10);
    expect(item?.lineTotal).toBe(20);
  });

  it('drops the quantity from the description it keeps', () => {
    expect(parseReceiptText('2x Drill Bits  20.00\n').items[0]?.description).toBe('Drill Bits');
  });

  it('ignores a zero or negative price', () => {
    expect(parseReceiptText('Freebie  0.00\n').items).toHaveLength(0);
  });
});

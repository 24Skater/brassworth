import { User, UserWithAuth, UserRole, Session } from '@/types';
import {
  AuthProviderInterface,
  LoginResult,
  MfaLoginResult,
  RoleProviderInterface,
} from '../types';
import { recordFailedAttempt, recordSuccessfulLogin, isLocked } from '../rateLimiter';
import { validatePasswordStrength } from '../passwordValidation';

const STORAGE_KEYS = {
  USERS: 'brassworth_all_users',
  CURRENT_USER: 'brassworth_user',
  USER_ROLES: 'brassworth_user_roles',
  SESSION: 'brassworth_session',
};

// Session configuration (in hours)
// Can be overridden via environment variables
const SESSION_EXPIRY_HOURS_REMEMBER = parseInt(
  import.meta.env.VITE_SESSION_EXPIRY_HOURS_REMEMBER || '720',
  10
); // 30 days if "remember me"
const SESSION_EXPIRY_HOURS_SHORT = parseInt(
  import.meta.env.VITE_SESSION_EXPIRY_HOURS_SHORT || '24',
  10
); // 24 hours if not "remember me"

// PBKDF2 configuration - secure key derivation
// New hashes are stored as "<iterations>$<hex>"; a bare hex hash predates that
// and was made with LEGACY_PBKDF2_ITERATIONS, so it still verifies and is
// upgraded on the next successful login.
export const PBKDF2_ITERATIONS = 600000;
const LEGACY_PBKDF2_ITERATIONS = 100000;
const PBKDF2_HASH = 'SHA-256';
const SALT_LENGTH = 16; // 128 bits

/**
 * Generate a cryptographically secure random salt
 */
function generateSalt(): string {
  const saltBytes = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  return Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash a password using PBKDF2 with the provided salt
 * This is significantly more secure than plain SHA-256 as it:
 * - Uses a unique salt per user (prevents rainbow table attacks)
 * - Uses key stretching with many iterations (slows down brute force)
 */
async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  return `${PBKDF2_ITERATIONS}$${await deriveHex(password, salt, PBKDF2_ITERATIONS)}`;
}

/** The iteration count and hex digest of a stored hash, either format. */
function parseStoredHash(stored: string): { iterations: number; hex: string } {
  const [count, hex] = stored.split('$');
  if (hex === undefined) return { iterations: LEGACY_PBKDF2_ITERATIONS, hex: stored };
  return { iterations: Number(count), hex };
}

async function deriveHex(password: string, salt: string, iterations: number): Promise<string> {
  const encoder = new TextEncoder();
  const passwordData = encoder.encode(password);
  const saltData = hexToUint8Array(salt);

  // Import password as a key
  const keyMaterial = await crypto.subtle.importKey('raw', passwordData, 'PBKDF2', false, [
    'deriveBits',
  ]);

  // Derive bits using PBKDF2
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltData,
      iterations,
      hash: PBKDF2_HASH,
    },
    keyMaterial,
    256 // 256 bits = 32 bytes
  );

  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Convert hex string to Uint8Array
 */
function hexToUint8Array(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

/** A random 24-character password for an admin to pass on once. */
function generateTemporaryPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

/**
 * Verify a password against a stored hash and salt
 */
async function verifyPassword(password: string, stored: string, salt: string): Promise<boolean> {
  const { iterations, hex } = parseStoredHash(stored);
  if (!Number.isSafeInteger(iterations) || iterations < 1) return false;
  const passwordHash = await deriveHex(password, salt, iterations);
  // Use timing-safe comparison to prevent timing attacks
  if (passwordHash.length !== hex.length) return false;
  let result = 0;
  for (let i = 0; i < passwordHash.length; i++) {
    result |= passwordHash.charCodeAt(i) ^ hex.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Legacy hash function for migrating old users (SHA-256 only)
 * @deprecated Use hashPasswordWithSalt instead
 */
async function legacyHashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class LocalStorageAuthProvider implements AuthProviderInterface {
  async login(email: string, password: string, rememberMe: boolean = false): Promise<LoginResult> {
    // Check if account is locked
    const lockStatus = await isLocked(email);
    if (lockStatus.isLocked) {
      return {
        user: null,
        error: `Account locked due to too many failed attempts. Please try again in ${lockStatus.minutesRemaining} minute(s).`,
      };
    }

    const users = this.getAllUsers();
    const userWithAuth = users.find((u) => u.email === email);

    if (!userWithAuth) {
      // The message must match the wrong-password branch exactly, including the
      // attempts counter. A caller that sees a counter for one address and not
      // another can enumerate which accounts exist.
      const attemptResult = await recordFailedAttempt(email);
      return {
        user: null,
        error: `Invalid email or password. ${attemptResult.remainingAttempts} attempt(s) remaining.`,
      };
    }

    let isValid = false;

    // Check if user has salt (new secure format) or needs migration (legacy format)
    if (userWithAuth.passwordSalt) {
      // New secure verification with PBKDF2 + salt
      isValid = await verifyPassword(
        password,
        userWithAuth.passwordHash,
        userWithAuth.passwordSalt
      );
      if (isValid && parseStoredHash(userWithAuth.passwordHash).iterations < PBKDF2_ITERATIONS) {
        await this.migrateUserPassword(userWithAuth, password);
      }
    } else {
      // Legacy verification for users created before salt was added
      const legacyHash = await legacyHashPassword(password);
      isValid = legacyHash === userWithAuth.passwordHash;

      // If legacy password is valid, migrate to new secure format
      if (isValid) {
        await this.migrateUserPassword(userWithAuth, password);
      }
    }

    if (!isValid) {
      // Record failed attempt
      const attemptResult = await recordFailedAttempt(email);
      if (attemptResult.isLocked) {
        return {
          user: null,
          error: `Too many failed attempts. Account locked for ${Math.ceil((attemptResult.lockedUntil! - Date.now()) / 60000)} minute(s).`,
        };
      }
      return {
        user: null,
        error: `Invalid email or password. ${attemptResult.remainingAttempts} attempt(s) remaining.`,
      };
    }

    // Record successful login (clears failed attempts)
    await recordSuccessfulLogin(email);

    const user: User = {
      id: userWithAuth.id,
      email: userWithAuth.email,
      name: userWithAuth.name,
      createdAt: userWithAuth.createdAt,
      mustChangePassword: userWithAuth.mustChangePassword === true,
    };

    // Create session with expiration
    const session = this.createSession(user.id, rememberMe);
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));

    return { user };
  }

  /** Browser-only accounts never stop for a code; two-step sign-in needs a server. */
  async completeMfaLogin(): Promise<MfaLoginResult> {
    return { user: null, error: 'Two-step sign-in needs a Brassworth server.', restart: true };
  }

  /**
   * Create a new session with expiration
   */
  private createSession(userId: string, rememberMe: boolean): Session {
    const now = new Date();
    const expiryHours = rememberMe ? SESSION_EXPIRY_HOURS_REMEMBER : SESSION_EXPIRY_HOURS_SHORT;
    const expiresAt = new Date(now.getTime() + expiryHours * 60 * 60 * 1000);

    return {
      userId,
      token: crypto.randomUUID(),
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      rememberMe,
    };
  }

  /**
   * Migrate a user from legacy SHA-256 hash to PBKDF2 with salt
   */
  private async migrateUserPassword(user: UserWithAuth, password: string): Promise<void> {
    const salt = generateSalt();
    const newHash = await hashPasswordWithSalt(password, salt);

    const users = this.getAllUsers();
    const userIndex = users.findIndex((u) => u.id === user.id);
    const stored = users[userIndex];
    if (stored) {
      stored.passwordHash = newHash;
      stored.passwordSalt = salt;
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    }
  }

  async signup(
    email: string,
    password: string,
    name: string
  ): Promise<{ user: User | null; error?: string }> {
    // Validate password strength
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return {
        user: null,
        error: `Password is too weak. ${passwordValidation.feedback.join('. ')}`,
      };
    }

    const users = this.getAllUsers();

    if (users.some((u) => u.email === email)) {
      return { user: null, error: 'User with this email already exists' };
    }

    // Generate a unique salt and hash with PBKDF2
    const salt = generateSalt();
    const passwordHash = await hashPasswordWithSalt(password, salt);

    const newUser: UserWithAuth = {
      id: crypto.randomUUID(),
      email,
      name,
      passwordHash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));

    const user: User = {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      createdAt: newUser.createdAt,
    };

    // Create session for new user (remember me by default for signup)
    const session = this.createSession(user.id, true);
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));

    return { user };
  }

  async logout(): Promise<void> {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  }

  getCurrentUser(): User | null {
    // Check if session is still valid before returning user
    const session = this.getSession();
    if (!session || this.isSessionExpired(session)) {
      // Clear expired session data
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      return null;
    }

    const data = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    return data ? JSON.parse(data) : null;
  }

  /**
   * Get the current session
   */
  getSession(): Session | null {
    const data = localStorage.getItem(STORAGE_KEYS.SESSION);
    return data ? JSON.parse(data) : null;
  }

  /**
   * Check if a session has expired
   */
  private isSessionExpired(session: Session): boolean {
    const expiresAt = new Date(session.expiresAt);
    return expiresAt <= new Date();
  }

  /**
   * Validate the current session
   */
  async validateSession(): Promise<boolean> {
    const session = this.getSession();
    if (!session) return false;

    if (this.isSessionExpired(session)) {
      // Clear expired session
      await this.logout();
      return false;
    }

    return true;
  }

  /**
   * Refresh the current session to extend its expiration
   * Returns true if successful, false if session is invalid/expired
   */
  async refreshSession(): Promise<boolean> {
    const session = this.getSession();
    if (!session) return false;

    // Don't refresh if already expired
    if (this.isSessionExpired(session)) {
      await this.logout();
      return false;
    }

    // Create a new session with refreshed expiration
    const newSession = this.createSession(session.userId, session.rememberMe);
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(newSession));

    return true;
  }

  listUsers(): User[] {
    return this.getAllUsers().map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      createdAt: u.createdAt,
    }));
  }

  async inviteUser(
    email: string,
    name: string,
    organizationId: string,
    role: UserRole
  ): Promise<{ user: User | null; temporaryPassword?: string; error?: string }> {
    const users = this.getAllUsers();

    if (users.some((u) => u.email === email)) {
      return { user: null, error: 'User with this email already exists' };
    }

    // No email in this mode, so the admin is shown this once and passes it on.
    const temporaryPassword = generateTemporaryPassword();
    const salt = generateSalt();
    const passwordHash = await hashPasswordWithSalt(temporaryPassword, salt);

    const newUser: UserWithAuth = {
      id: crypto.randomUUID(),
      email,
      name,
      passwordHash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
      mustChangePassword: true,
    };

    users.push(newUser);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));

    // Assign role
    const roleProvider = new LocalStorageRoleProvider();
    roleProvider.setUserRole(newUser.id, organizationId, role);

    const user: User = {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      createdAt: newUser.createdAt,
    };

    return { user, temporaryPassword };
  }

  async resetUserPassword(userId: string): Promise<{ temporaryPassword?: string; error?: string }> {
    const target = this.getAllUsers().find((u) => u.id === userId);
    if (!target) return { error: 'User not found' };
    if (target.id === this.getCurrentUser()?.id) {
      return { error: 'Change your own password in Settings → Account.' };
    }

    const temporaryPassword = generateTemporaryPassword();
    const salt = generateSalt();
    const passwordHash = await hashPasswordWithSalt(temporaryPassword, salt);
    const users = this.getAllUsers().map((u) =>
      u.id === userId ? { ...u, passwordHash, passwordSalt: salt, mustChangePassword: true } : u
    );
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    // A locked-out user should be able to use the new password straight away.
    await recordSuccessfulLogin(target.email);
    return { temporaryPassword };
  }

  async removeUser(
    userId: string,
    organizationId: string
  ): Promise<{ success: boolean; error?: string }> {
    const users = this.getAllUsers();
    const filteredUsers = users.filter((u) => u.id !== userId);

    if (filteredUsers.length === users.length) {
      return { success: false, error: 'User not found' };
    }

    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(filteredUsers));

    // Remove role
    const roleProvider = new LocalStorageRoleProvider();
    roleProvider.removeUserRole(userId, organizationId);

    return { success: true };
  }

  async updateProfile(name: string): Promise<{ user: User | null; error?: string }> {
    const current = this.getCurrentUser();
    const trimmed = name.trim();
    if (!current) return { user: null, error: 'Not signed in.' };
    if (!trimmed || trimmed.length > 200) {
      return { user: null, error: 'Enter a name of up to 200 characters.' };
    }

    const users = this.getAllUsers().map((u) =>
      u.id === current.id ? { ...u, name: trimmed } : u
    );
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    const user: User = { ...current, name: trimmed };
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
    return { user };
  }

  /** Check the signed-in user's password, with the same lockout as sign-in. */
  private async verifyCurrentUser(
    password: string
  ): Promise<{ stored: UserWithAuth; error?: undefined } | { stored?: undefined; error: string }> {
    const current = this.getCurrentUser();
    const stored = current && this.getAllUsers().find((u) => u.id === current.id);
    if (!stored) return { error: 'Not signed in.' };

    // Same lockout as sign-in, so an unattended session cannot be used to
    // guess the password at leisure.
    const lock = await isLocked(stored.email);
    if (lock.isLocked) {
      return { error: `Too many wrong attempts. Try again in ${lock.minutesRemaining} minute(s).` };
    }

    const isValid = stored.passwordSalt
      ? await verifyPassword(password, stored.passwordHash, stored.passwordSalt)
      : (await legacyHashPassword(password)) === stored.passwordHash;
    if (!isValid) {
      await recordFailedAttempt(stored.email);
      return { error: 'Your current password is incorrect.' };
    }
    await recordSuccessfulLogin(stored.email);
    return { stored };
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    const { stored, error } = await this.verifyCurrentUser(currentPassword);
    if (!stored) return { success: false, error };

    if (newPassword === currentPassword) {
      return { success: false, error: 'Choose a password different from the current one.' };
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.isValid) {
      return { success: false, error: `Password is too weak. ${strength.feedback.join('. ')}` };
    }

    const salt = generateSalt();
    const passwordHash = await hashPasswordWithSalt(newPassword, salt);
    const users = this.getAllUsers().map((u) =>
      u.id === stored.id ? { ...u, passwordHash, passwordSalt: salt, mustChangePassword: false } : u
    );
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    const current = this.getCurrentUser();
    if (current) {
      localStorage.setItem(
        STORAGE_KEYS.CURRENT_USER,
        JSON.stringify({ ...current, mustChangePassword: false })
      );
    }
    return { success: true };
  }

  async deleteAccount(password: string): Promise<{ success: boolean; error?: string }> {
    const { stored, error } = await this.verifyCurrentUser(password);
    if (!stored) return { success: false, error };

    // Only the account goes. Properties and items stay in this browser.
    const users = this.getAllUsers().filter((u) => u.id !== stored.id);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    const roles = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER_ROLES) ?? '[]') as Array<{
      userId: string;
    }>;
    localStorage.setItem(
      STORAGE_KEYS.USER_ROLES,
      JSON.stringify(roles.filter((r) => r.userId !== stored.id))
    );
    await this.logout();
    return { success: true };
  }

  private getAllUsers(): UserWithAuth[] {
    const data = localStorage.getItem(STORAGE_KEYS.USERS);
    return data ? JSON.parse(data) : [];
  }
}

export class LocalStorageRoleProvider implements RoleProviderInterface {
  getUserRole(userId: string, organizationId: string): UserRole | null {
    const roles = this.getAllRoles();
    const userRole = roles.find((r) => r.userId === userId && r.organizationId === organizationId);
    return userRole?.role ?? null;
  }

  setUserRole(userId: string, organizationId: string, role: UserRole): void {
    const roles = this.getAllRoles();
    const existingIndex = roles.findIndex(
      (r) => r.userId === userId && r.organizationId === organizationId
    );

    const existingRole = roles[existingIndex];
    if (existingRole) {
      existingRole.role = role;
    } else {
      roles.push({
        id: crypto.randomUUID(),
        userId,
        organizationId,
        role,
      });
    }

    localStorage.setItem(STORAGE_KEYS.USER_ROLES, JSON.stringify(roles));
  }

  removeUserRole(userId: string, organizationId: string): void {
    const roles = this.getAllRoles();
    const filteredRoles = roles.filter(
      (r) => !(r.userId === userId && r.organizationId === organizationId)
    );
    localStorage.setItem(STORAGE_KEYS.USER_ROLES, JSON.stringify(filteredRoles));
  }

  getUserRolesInOrg(organizationId: string): Array<{ userId: string; role: UserRole }> {
    const roles = this.getAllRoles();
    return roles
      .filter((r) => r.organizationId === organizationId)
      .map((r) => ({ userId: r.userId, role: r.role }));
  }

  private getAllRoles(): Array<{
    id: string;
    userId: string;
    organizationId: string;
    role: UserRole;
  }> {
    const data = localStorage.getItem(STORAGE_KEYS.USER_ROLES);
    return data ? JSON.parse(data) : [];
  }
}

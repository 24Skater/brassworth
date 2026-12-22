import { User, UserRole, Session } from '@/types';

/** A password sign-in either finishes, fails, or stops for an authenticator code. */
export type LoginResult =
  | { user: User; error?: undefined; mfaToken?: undefined }
  | { user: null; error: string; mfaToken?: undefined }
  | { user: null; error?: undefined; mfaToken: string };

export interface MfaLoginResult {
  user: User | null;
  error?: string;
  /** The sign-in token is gone (expired, used up, or too many wrong codes): ask for the password again. */
  restart?: boolean;
}

/** A failed code step. restart: the password must be entered again. */
export class MfaSignInError extends Error {
  constructor(
    message: string,
    readonly restart: boolean
  ) {
    super(message);
    this.name = 'MfaSignInError';
  }
}

export interface AuthProviderInterface {
  login(email: string, password: string, rememberMe?: boolean): Promise<LoginResult>;
  /** Finish a sign-in that stopped for a code: a current authenticator code or a backup code. */
  completeMfaLogin(mfaToken: string, code: string): Promise<MfaLoginResult>;
  signup(
    email: string,
    password: string,
    name: string,
    /** An invite link's token. Server installs only. */
    invite?: string
  ): Promise<{ user: User | null; error?: string }>;
  logout(): Promise<void>;
  getCurrentUser(): User | null;
  validateSession(): Promise<boolean>;
  refreshSession(): Promise<boolean>;
  getSession(): Session | null;
  listUsers(): User[];
  inviteUser(
    email: string,
    name: string,
    organizationId: string,
    role: UserRole
  ): Promise<{ user: User | null; temporaryPassword?: string; error?: string }>;
  removeUser(userId: string, organizationId: string): Promise<{ success: boolean; error?: string }>;
  /** Give another user a new temporary password, returned once for the admin to pass on. */
  resetUserPassword(userId: string): Promise<{ temporaryPassword?: string; error?: string }>;
  /** Change the signed-in user's display name. */
  updateProfile(name: string): Promise<{ user: User | null; error?: string }>;
  /** Change the signed-in user's password, after checking the current one. */
  changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }>;
  /** Delete the signed-in account after checking its password, then sign out. */
  deleteAccount(password: string): Promise<{ success: boolean; error?: string }>;
}

export interface RoleProviderInterface {
  getUserRole(userId: string, organizationId: string): UserRole | null;
  setUserRole(userId: string, organizationId: string, role: UserRole): void;
  removeUserRole(userId: string, organizationId: string): void;
  getUserRolesInOrg(organizationId: string): Array<{ userId: string; role: UserRole }>;
}

export type Permission =
  | 'canViewItems'
  | 'canAddItems'
  | 'canEditItems'
  | 'canDeleteItems'
  | 'canArchiveItems'
  | 'canManageLocations'
  | 'canManageCategories'
  | 'canManageUsers'
  | 'canManageOrganization'
  | 'canExportData';

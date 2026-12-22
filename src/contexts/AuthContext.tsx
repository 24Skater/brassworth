import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from 'react';
import { User, UserRole } from '@/types';
import { createAuthProvider } from '@/lib/auth';
import { MfaSignInError } from '@/lib/auth/types';
import { clearApiCache } from '@/lib/storage/apiCache';
import { SESSION_EXPIRED_EVENT } from '@/lib/storage/providers/apiProvider';
import { toast } from 'sonner';

// Session check interval (5 minutes)
const SESSION_CHECK_INTERVAL = 5 * 60 * 1000;

interface AuthContextType {
  user: User | null;
  /** Resolves null when signed in, or with a token when an authenticator code is needed next. */
  login: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ mfaToken: string } | null>;
  /** The code step of sign-in. Throws MfaSignInError. */
  completeMfaLogin: (mfaToken: string, code: string) => Promise<void>;
  /** Re-read the signed-in user from the provider, after a change made elsewhere (two-step settings). */
  reloadUser: () => Promise<void>;
  /** `invite` is an invite link's token: the new account joins that property. */
  signup: (email: string, password: string, name: string, invite?: string) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  isSessionExpired: boolean;
  refreshSession: () => Promise<boolean>;
  listUsers: () => User[];
  inviteUser: (
    email: string,
    name: string,
    organizationId: string,
    role: UserRole
  ) => Promise<string | undefined>;
  removeUser: (userId: string, organizationId: string) => Promise<void>;
  /** Returns the new temporary password, to be shown once. */
  resetUserPassword: (userId: string) => Promise<string>;
  updateProfile: (name: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  /** Delete the signed-in account. The caller decides where to go next. */
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  // Memoised: previously this ran on every render, producing a new provider
  // instance each time and defeating any provider-held state.
  const authProvider = useMemo(() => createAuthProvider(), []);

  // Check session validity
  const checkSession = useCallback(async () => {
    const isValid = await authProvider.validateSession();
    if (!isValid && user) {
      setUser(null);
      setIsSessionExpired(true);
    }
  }, [authProvider, user]);

  // Initial session check. Runs once on mount.
  //
  // This was previously combined with the periodic-check effect and keyed on
  // [checkSession], which changes whenever `user` does. The result was that
  // logging in re-ran the whole initialisation pass and immediately cleared the
  // user it had just set. Keeping the two effects separate fixes that.
  useEffect(() => {
    let cancelled = false;

    const initializeAuth = async () => {
      const isValid = await authProvider.validateSession();
      if (cancelled) return;

      setUser(isValid ? authProvider.getCurrentUser() : null);
      setIsLoading(false);
    };

    initializeAuth();

    return () => {
      cancelled = true;
    };
  }, [authProvider]);

  // Periodic session revalidation, independent of the initial check.
  useEffect(() => {
    const interval = setInterval(checkSession, SESSION_CHECK_INTERVAL);
    return () => clearInterval(interval);
  }, [checkSession]);

  // The server answered 401 mid-use: the session ended (expired, revoked, or
  // signed out elsewhere). Say so once; isSessionExpired sends the app to /auth.
  // Only while signed in; the toast id keeps a burst of 401s to one message.
  useEffect(() => {
    if (!user) return;
    const onExpired = () => {
      toast.error('Your session has ended. Please sign in again.', { id: 'session-expired' });
      void clearApiCache();
      setUser(null);
      setIsSessionExpired(true);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [user]);

  const signup = async (email: string, password: string, name: string, invite?: string) => {
    const result = await authProvider.signup(email, password, name, invite);
    if (result.error) {
      throw new Error(result.error);
    }
    setUser(result.user);
    setIsSessionExpired(false);
  };

  const login = async (email: string, password: string, rememberMe: boolean = false) => {
    // A session can end without ever reaching logout — a closed tab, a crash,
    // an expiry. Clearing on the way in as well means a stale cache cannot
    // outlive the person who filled it.
    await clearApiCache();
    const result = await authProvider.login(email, password, rememberMe);
    if (result.error !== undefined) {
      throw new Error(result.error);
    }
    if (result.mfaToken !== undefined) return { mfaToken: result.mfaToken };
    setUser(result.user);
    setIsSessionExpired(false);
    return null;
  };

  const completeMfaLogin = async (mfaToken: string, code: string) => {
    const result = await authProvider.completeMfaLogin(mfaToken, code);
    if (!result.user) {
      throw new MfaSignInError(result.error ?? 'Could not sign in.', result.restart === true);
    }
    setUser(result.user);
    setIsSessionExpired(false);
  };

  const reloadUser = async () => {
    const isValid = await authProvider.validateSession();
    setUser(isValid ? authProvider.getCurrentUser() : null);
  };

  const logout = () => {
    authProvider.logout();
    // Cached API reads outlive the session that fetched them, and they are
    // keyed by URL rather than by who asked. Leaving them behind hands the
    // next person to sign in on this machine the last person's data.
    void clearApiCache();
    setUser(null);
    setIsSessionExpired(false);
  };

  const refreshSession = async (): Promise<boolean> => {
    const success = await authProvider.refreshSession();
    if (success) {
      setIsSessionExpired(false);
    }
    return success;
  };

  const listUsers = (): User[] => {
    return authProvider.listUsers();
  };

  const inviteUser = async (
    email: string,
    name: string,
    organizationId: string,
    role: UserRole
  ) => {
    const result = await authProvider.inviteUser(email, name, organizationId, role);
    if (result.error) {
      throw new Error(result.error);
    }
    return result.temporaryPassword;
  };

  const resetUserPassword = async (userId: string) => {
    const result = await authProvider.resetUserPassword(userId);
    if (result.error || !result.temporaryPassword) {
      throw new Error(result.error ?? 'Could not reset the password.');
    }
    return result.temporaryPassword;
  };

  const removeUser = async (userId: string, organizationId: string) => {
    const result = await authProvider.removeUser(userId, organizationId);
    if (result.error) {
      throw new Error(result.error);
    }
  };

  const updateProfile = async (name: string) => {
    const result = await authProvider.updateProfile(name);
    if (result.error) throw new Error(result.error);
    setUser(result.user);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    const result = await authProvider.changePassword(currentPassword, newPassword);
    if (result.error) throw new Error(result.error);
    setUser((current) => (current ? { ...current, mustChangePassword: false } : current));
  };

  const deleteAccount = async (password: string) => {
    const result = await authProvider.deleteAccount(password);
    if (result.error) throw new Error(result.error);
    void clearApiCache();
    setUser(null);
    setIsSessionExpired(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        completeMfaLogin,
        reloadUser,
        signup,
        logout,
        isLoading,
        isSessionExpired,
        refreshSession,
        listUsers,
        inviteUser,
        removeUser,
        resetUserPassword,
        updateProfile,
        changePassword,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { ChangePasswordForm } from '@/components/settings/ProfileForms';

/**
 * Stands in for every page while someone is still on a temporary password.
 * The server refuses their other requests too, so this is the honest screen to
 * show rather than pages that would fail to load.
 */
export function PasswordChangeGate({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user?.mustChangePassword) return <>{children}</>;

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-4 py-12">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-foreground">Choose a new password</h1>
        <p className="text-muted-foreground">
          You signed in with a temporary password, {user.name}. Choose your own to carry on. Your
          current password is the temporary one you were given.
        </p>
      </div>
      <ChangePasswordForm />
      <Button
        variant="ghost"
        className="self-start"
        onClick={() => {
          logout();
          navigate('/');
        }}
      >
        <LogOut className="mr-2 h-4 w-4" aria-hidden />
        Sign out instead
      </Button>
    </main>
  );
}

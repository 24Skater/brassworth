import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

const apiBase = import.meta.env.VITE_API_BASE_URL ?? '';

/**
 * "Sign in with <provider>", shown only when the server has single sign-on
 * configured. Login errors no longer say an account uses SSO (that would
 * reveal which accounts exist), so the static hint below carries that instead.
 */
export function SsoSignIn() {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${apiBase}/api/auth/oidc/status`)
      .then((res) => (res.ok ? res.json() : null))
      .then((status: { enabled?: boolean; label?: string } | null) => {
        if (active && status?.enabled) setLabel(status.label || 'single sign-on');
      })
      // No button is the right fallback when the status cannot be read.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!label) return null;
  return (
    <div className="mt-4 space-y-2 text-center">
      <Button asChild variant="outline" className="w-full">
        <a href={`${apiBase}/api/auth/oidc/start`}>Sign in with {label}</a>
      </Button>
      <p className="text-sm text-muted-foreground">
        Signed up with {label}? Use this button; your account has no password.
      </p>
    </div>
  );
}

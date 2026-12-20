import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getAuthConfig, requestPasswordReset } from '@/lib/email/api';

/**
 * "Forgot password?", shown only when the server can actually email a link.
 * The answer is the same whether or not the address has an account.
 */
export function ForgotPassword() {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    let active = true;
    getAuthConfig()
      .then((config) => active && setAvailable(Boolean(config.passwordResetByEmail)))
      // No link is the right fallback when the config cannot be read.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!available) return null;
  if (!open) {
    return (
      <Button type="button" variant="link" className="px-0" onClick={() => setOpen(true)}>
        Forgot password?
      </Button>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    setError(null);
    try {
      setMessage((await requestPasswordReset(email)).message);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not send the link.');
    } finally {
      setIsSending(false);
    }
  };

  if (message) {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {message}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-2" aria-label="Reset your password">
      <Label htmlFor="forgot-email">Email for the reset link</Label>
      <Input
        id="forgot-email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="outline" className="w-full" disabled={isSending}>
        {isSending ? 'Sending…' : 'Email me a reset link'}
      </Button>
    </form>
  );
}

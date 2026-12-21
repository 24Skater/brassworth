import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { MfaSignInError } from '@/lib/auth/types';

interface MfaCodeStepProps {
  mfaToken: string;
  onSignedIn: () => void;
  /** The token is gone (timed out or too many wrong codes): back to the password. */
  onRestart: () => void;
}

/** The second step of signing in, for accounts with two-step sign-in on. */
export function MfaCodeStep({ mfaToken, onSignedIn, onRestart }: MfaCodeStepProps) {
  const { completeMfaLogin } = useAuth();
  const [code, setCode] = useState('');
  const [useBackup, setUseBackup] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await completeMfaLogin(mfaToken, code.trim());
      onSignedIn();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not sign in.');
      setBusy(false);
      setCode('');
      if (error instanceof MfaSignInError && error.restart) onRestart();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="mfa-code">{useBackup ? 'Backup code' : 'Authentication code'}</Label>
        <Input
          id="mfa-code"
          inputMode={useBackup ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          aria-describedby="mfa-code-hint"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <p id="mfa-code-hint" className="text-sm text-muted-foreground">
          {useBackup
            ? 'Enter one of the backup codes you saved. Each works once.'
            : 'Enter the 6-digit code from your authenticator app.'}
        </p>
      </div>
      <Button type="submit" className="w-full" disabled={busy || !code.trim()}>
        {busy ? 'Checking…' : 'Continue'}
      </Button>
      <div className="flex justify-between gap-2">
        <Button
          type="button"
          variant="link"
          className="px-0"
          onClick={() => {
            setUseBackup((value) => !value);
            setCode('');
          }}
        >
          {useBackup ? 'Use your authenticator app' : 'Use a backup code'}
        </Button>
        <Button type="button" variant="link" className="px-0" onClick={onRestart}>
          Start over
        </Button>
      </div>
    </form>
  );
}

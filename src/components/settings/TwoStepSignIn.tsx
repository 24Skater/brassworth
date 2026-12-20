import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { qrSvg } from '@/lib/labels/qr';
import {
  disableMfa,
  enableMfa,
  regenerateBackupCodes,
  startMfaSetup,
  type MfaSetup,
} from '@/lib/auth/mfaApi';

type Mode =
  | { kind: 'idle' }
  | { kind: 'setup'; setup: MfaSetup; qr: string }
  | { kind: 'confirm'; action: 'disable' | 'regenerate' }
  | { kind: 'codes'; codes: string[] };

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';

/**
 * Authenticator-app two-step sign-in for a server account with a password.
 * The caller decides whether to show it (server tier, not SSO-only).
 */
export function TwoStepSignInCard() {
  const { user, reloadUser } = useAuth();
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const enabled = user?.mfaEnabled === true;

  const begin = async () => {
    setBusy(true);
    try {
      const setup = await startMfaSetup();
      const qr = `data:image/svg+xml;utf8,${encodeURIComponent(await qrSvg(setup.otpauthUrl))}`;
      setMode({ kind: 'setup', setup, qr });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const turnOn = (password: string, code: string) =>
    run(async () => {
      const { backupCodes } = await enableMfa(password, code);
      setMode({ kind: 'codes', codes: backupCodes });
      toast.success('Two-step sign-in is on');
      await reloadUser();
    });

  const confirm = (action: 'disable' | 'regenerate') => (password: string, code: string) =>
    run(async () => {
      if (action === 'disable') {
        await disableMfa(password, code);
        setMode({ kind: 'idle' });
        toast.success('Two-step sign-in is off');
        await reloadUser();
      } else {
        const { backupCodes } = await regenerateBackupCodes(password, code);
        setMode({ kind: 'codes', codes: backupCodes });
        toast.success('New backup codes made. The old ones no longer work.');
      }
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Two-step sign-in</CardTitle>
        <CardDescription>
          {enabled
            ? 'On. Signing in asks for a code from your authenticator app after your password.'
            : 'Off. Add a code from an authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password, to your password.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {mode.kind === 'codes' ? (
          <BackupCodes codes={mode.codes} onDone={() => setMode({ kind: 'idle' })} />
        ) : mode.kind === 'setup' ? (
          <div className="max-w-md space-y-4">
            <p className="text-sm">
              Scan this with your authenticator app, or type the key into it instead.
            </p>
            <img
              src={mode.qr}
              alt="QR code to add Brassworth to your authenticator app"
              width={192}
              height={192}
              className="rounded-md border bg-white p-2"
            />
            <div>
              <p className="text-sm text-muted-foreground">Key for typing in</p>
              <code
                data-testid="mfa-secret"
                className="block select-all break-all font-mono text-sm tracking-wider"
              >
                {mode.setup.secret.replace(/(.{4})/g, '$1 ').trim()}
              </code>
            </div>
            <ConfirmForm
              idPrefix="mfaEnable"
              codeHint="Enter the 6-digit code the app now shows."
              submitLabel="Turn on"
              busy={busy}
              onSubmit={turnOn}
              onCancel={() => setMode({ kind: 'idle' })}
            />
          </div>
        ) : mode.kind === 'confirm' ? (
          <ConfirmForm
            idPrefix={`mfa-${mode.action}`}
            codeHint="A code from your authenticator app, or one of your backup codes."
            submitLabel={mode.action === 'disable' ? 'Turn off' : 'Make new backup codes'}
            destructive={mode.action === 'disable'}
            busy={busy}
            onSubmit={confirm(mode.action)}
            onCancel={() => setMode({ kind: 'idle' })}
          />
        ) : enabled ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setMode({ kind: 'confirm', action: 'regenerate' })}
            >
              New backup codes
            </Button>
            <Button
              variant="destructive"
              onClick={() => setMode({ kind: 'confirm', action: 'disable' })}
            >
              Turn off
            </Button>
          </div>
        ) : (
          <Button onClick={begin} disabled={busy}>
            {busy ? 'Starting…' : 'Set up'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

interface ConfirmFormProps {
  idPrefix: string;
  codeHint: string;
  submitLabel: string;
  destructive?: boolean;
  busy: boolean;
  onSubmit: (password: string, code: string) => Promise<void>;
  onCancel: () => void;
}

/** A code and the current password, which every change to two-step sign-in asks for. */
function ConfirmForm({
  idPrefix,
  codeHint,
  submitLabel,
  destructive,
  busy,
  onSubmit,
  onCancel,
}: ConfirmFormProps) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit(password, code.trim());
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-code`}>Code</Label>
        <Input
          id={`${idPrefix}-code`}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-describedby={`${idPrefix}-code-hint`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <p id={`${idPrefix}-code-hint`} className="text-sm text-muted-foreground">
          {codeHint}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-password`}>Current password</Label>
        <Input
          id={`${idPrefix}-password`}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={destructive ? 'destructive' : 'default'}
          disabled={!code.trim() || !password || busy}
        >
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The backup codes, shown once. Nothing keeps them after "I've saved these". */
function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = `Brassworth backup codes. Each works once.\n\n${codes.join('\n')}\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy. Select the codes and copy them instead.');
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'brassworth-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-md space-y-4">
      <p className="text-sm">
        Keep these somewhere safe. If you lose your phone, each one signs you in once. They are
        shown only now.
      </p>
      <ol
        aria-label="Backup codes"
        className="grid grid-cols-2 gap-2 rounded-md bg-muted p-3 font-mono text-sm"
      >
        {codes.map((code) => (
          <li key={code} className="select-all">
            {code}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={copy}>
          Copy
        </Button>
        <Button type="button" variant="outline" onClick={download}>
          Download (.txt)
        </Button>
        <Button type="button" onClick={onDone}>
          I&apos;ve saved these
        </Button>
      </div>
    </div>
  );
}

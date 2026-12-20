import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { EMAIL_PRESETS, M365_NOTE, presetById } from '@/lib/email/presets';
import {
  getEmailSettings,
  saveEmailSettings,
  sendTestEmail,
  type EmailSettingsInput,
} from '@/lib/email/api';

const EMPTY: EmailSettingsInput = {
  provider: 'custom',
  host: '',
  port: 587,
  secure: false,
  username: '',
  password: '',
  fromAddress: '',
  fromName: 'Brassworth',
};

type Action = 'save' | 'test';

const FIXED_USERNAMES = new Set(EMAIL_PRESETS.flatMap((preset) => preset.username ?? []));

/**
 * The server's outbound mail, for server operators only. Renders nothing for
 * anyone else; the server refuses them regardless.
 */
export function EmailSettings() {
  const { user } = useAuth();
  const [form, setForm] = useState<EmailSettingsInput | null>(null);
  const [hasPassword, setHasPassword] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const knownNotOperator = user?.isOperator === false;

  useEffect(() => {
    if (knownNotOperator) return;
    let active = true;
    getEmailSettings()
      .then((saved) => {
        if (!active) return;
        setHasPassword(Boolean(saved?.hasPassword));
        if (!saved) return setForm(EMPTY);
        const { hasPassword: _saved, updatedAt: _at, ...fields } = saved;
        setForm({ ...fields, password: '' });
      })
      // 403 for anyone who is not an operator: the card stays hidden.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [knownNotOperator]);

  if (knownNotOperator || !form) return null;

  const update = (patch: Partial<EmailSettingsInput>) => setForm({ ...form, ...patch });
  const preset = presetById(form.provider);

  const choosePreset = (id: string) => {
    const chosen = presetById(id);
    if (!chosen) return;
    update({
      provider: chosen.id,
      host: chosen.host,
      port: chosen.port,
      secure: chosen.secure,
      // Keep what was typed, unless it was another provider's fixed username.
      username: chosen.username ?? (FIXED_USERNAMES.has(form.username) ? '' : form.username),
    });
  };

  const run = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending === 'save') {
        await saveEmailSettings(form, currentPassword);
        if (form.password) setHasPassword(true);
        update({ password: '' });
        toast.success('Email settings saved');
      } else {
        const { sentTo } = await sendTestEmail(currentPassword);
        toast.success(`Test email sent to ${sentTo}`);
      }
      setPending(null);
      setCurrentPassword('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Email</CardTitle>
        <CardDescription>
          The mail server Brassworth sends password reset links and security notices through. Only
          server operators see this.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="emailProvider">Provider</Label>
          <Select value={form.provider} onValueChange={choosePreset}>
            <SelectTrigger id="emailProvider">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EMAIL_PRESETS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {preset && <p className="text-sm text-muted-foreground">{preset.help}</p>}
          <p className="text-sm text-muted-foreground">{M365_NOTE}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field id="emailHost" label="SMTP host">
            <Input
              id="emailHost"
              value={form.host}
              onChange={(e) => update({ host: e.target.value })}
            />
          </Field>
          <Field id="emailPort" label="Port">
            <Input
              id="emailPort"
              type="number"
              min={1}
              max={65535}
              value={form.port}
              onChange={(e) => update({ port: Number(e.target.value) })}
            />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Switch
            id="emailSecure"
            checked={form.secure}
            onCheckedChange={(secure) => update({ secure })}
          />
          <Label htmlFor="emailSecure">Use TLS from the start (port 465)</Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="emailUsername" label="Username">
            <Input
              id="emailUsername"
              autoComplete="off"
              value={form.username}
              onChange={(e) => update({ username: e.target.value })}
            />
          </Field>
          <Field id="emailPassword" label="Password">
            <Input
              id="emailPassword"
              type="password"
              autoComplete="new-password"
              placeholder={hasPassword ? 'Saved — leave blank to keep' : ''}
              value={form.password}
              onChange={(e) => update({ password: e.target.value })}
            />
          </Field>
          <Field id="emailFromName" label="From name">
            <Input
              id="emailFromName"
              value={form.fromName}
              onChange={(e) => update({ fromName: e.target.value })}
            />
          </Field>
          <Field id="emailFromAddress" label="From address">
            <Input
              id="emailFromAddress"
              type="email"
              value={form.fromAddress}
              onChange={(e) => update({ fromAddress: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPending('save')}>Save email settings</Button>
          <Button variant="outline" onClick={() => setPending('test')}>
            Send a test email
          </Button>
        </div>
        <AlertDialog
          open={pending !== null}
          onOpenChange={(open) => {
            if (!open) {
              setPending(null);
              setCurrentPassword('');
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirm it's you</AlertDialogTitle>
              <AlertDialogDescription>
                {pending === 'test'
                  ? `Enter your password to send a test email to ${user?.email ?? 'your address'} with the saved settings.`
                  : 'Enter your password to save the email settings.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="emailConfirmPassword">Current password</Label>
              <Input
                id="emailConfirmPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <Button disabled={busy} onClick={run}>
                {pending === 'test' ? 'Send test' : 'Save'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

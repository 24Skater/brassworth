import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { useAuth } from '@/contexts/AuthContext';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Could not save.');

/** Change the name other people on the property see. */
export function DisplayNameForm({ currentName }: { currentName: string }) {
  const { updateProfile } = useAuth();
  const [name, setName] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);
  const unchanged = name.trim() === currentName || !name.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      await updateProfile(name);
      toast.success('Name updated');
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Display name</CardTitle>
        <CardDescription>How you appear to everyone on your properties.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor="displayName">Name</Label>
            <Input
              id="displayName"
              value={name}
              maxLength={200}
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={unchanged || isSaving}>
            {isSaving ? 'Saving…' : 'Save name'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Change your password; needs the current one first. */
export function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const mismatch = confirm.length > 0 && next !== confirm;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (next !== confirm) return;
    setIsSaving(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Password changed');
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>
          Other devices signed in to your account are signed out when you change it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="max-w-md space-y-4">
          <div className="space-y-2">
            <Label htmlFor="currentPassword">Current password</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="newPassword">New password</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <PasswordStrengthIndicator password={next} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirm}
              aria-invalid={mismatch}
              aria-describedby={mismatch ? 'confirmPasswordError' : undefined}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {mismatch && (
              <p id="confirmPasswordError" className="text-sm text-destructive">
                The passwords do not match.
              </p>
            )}
          </div>
          <Button type="submit" disabled={!current || !next || next !== confirm || isSaving}>
            {isSaving ? 'Changing…' : 'Change password'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

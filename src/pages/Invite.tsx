import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { getRoleDescription, getRoleLabel } from '@/lib/auth/permissions';
import { validatePasswordStrength } from '@/lib/auth/passwordValidation';
import { acceptInvite, previewInvite, type InvitePreview } from '@/lib/members/api';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';

/** Where an invite link lands. Nothing is spent until the person chooses to join. */
export default function Invite() {
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, logout, signup } = useAuth();
  const { reloadOrganizations } = useOrganization();
  const token = hash.slice(1) || (state as { invite?: string } | null)?.invite || '';
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });

  // Out of the address bar and history, but kept across a refresh.
  useEffect(() => {
    if (hash) navigate('/invite', { replace: true, state: { invite: hash.slice(1) } });
  }, [hash, navigate]);

  useEffect(() => {
    let active = true;
    setPreview(null);
    setError(null);
    if (token) {
      previewInvite(token)
        .then((found) => active && setPreview(found))
        .catch((failure) => active && setError(messageOf(failure)));
    }
    return () => {
      active = false;
    };
  }, [token]);

  const run = async (join: () => Promise<void>) => {
    setError(null);
    setIsJoining(true);
    try {
      await join();
      toast.success(`You joined ${preview?.organizationName}`);
      navigate('/dashboard');
    } catch (failure) {
      setError(messageOf(failure));
      setIsJoining(false);
    }
  };

  const join = () =>
    run(async () => {
      const { organizationId } = await acceptInvite(token);
      // Joined by now: a failed refresh must not read as a failed join.
      await reloadOrganizations(organizationId).catch(() => undefined);
    });

  const createAccount = (event: React.FormEvent) => {
    event.preventDefault();
    const strength = validatePasswordStrength(form.password);
    if (!strength.isValid) return setError(strength.feedback.join('. '));
    void run(() => signup(form.email, form.password, form.name, token));
  };

  const field = (name: keyof typeof form) => ({
    id: `invite-${name}`,
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: e.target.value }),
    required: true,
  });

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{preview ? `Join ${preview.organizationName}` : 'Join a property'}</CardTitle>
          {preview && (
            <CardDescription>
              {preview.invitedBy} invited you as {getRoleLabel(preview.role)}:{' '}
              {getRoleDescription(preview.role)}.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {!token && (
            <p className="text-sm text-muted-foreground">
              This link is missing its code. Copy the whole link and open it again.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {preview && !isLoading && user && (
            <>
              <p className="text-sm">
                You are signed in as <strong>{user.email}</strong>.
              </p>
              <Button className="w-full" onClick={join} disabled={isJoining}>
                {isJoining ? 'Joining…' : 'Join'}
              </Button>
              <Button variant="ghost" className="w-full" onClick={logout} disabled={isJoining}>
                Use another account
              </Button>
            </>
          )}
          {preview && !isLoading && !user && (
            <>
              <form onSubmit={createAccount} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="invite-name">Name</Label>
                  <Input autoComplete="name" maxLength={200} {...field('name')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="invite-email">Email</Label>
                  <Input type="email" autoComplete="email" {...field('email')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="invite-password">Password</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    {...field('password')}
                  />
                  {form.password && <PasswordStrengthIndicator password={form.password} />}
                </div>
                <Button type="submit" className="w-full" disabled={isJoining}>
                  {isJoining ? 'Joining…' : 'Create account and join'}
                </Button>
              </form>
              <Button asChild variant="outline" className="w-full">
                <Link to="/auth" state={{ invite: token }}>
                  I already have an account
                </Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

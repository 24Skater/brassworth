import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useRoles } from '@/contexts/RolesContext';
import { getRoleLabel } from '@/lib/auth/permissions';
import { ChangePasswordForm, DisplayNameForm } from './ProfileForms';
import { DeleteAccountCard } from './DeleteAccount';
import { TwoStepSignInCard } from './TwoStepSignIn';

const onServer = import.meta.env.VITE_STORAGE_PROVIDER === 'api';

/** Who you are signed in as, where your data lives, and a way out. Shown to everyone. */
export function AccountSettings() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { currentOrg } = useOrganization();
  const { getUserRole } = useRoles();

  if (!user || !currentOrg) return null;
  const role = getUserRole(user.id, currentOrg.id);

  const rows: Array<[string, string]> = [
    ['Name', user.name],
    ['Email', user.email],
    ['Role in this property', role ? getRoleLabel(role) : 'No role'],
    [
      'Where your data is kept',
      onServer
        ? 'On your Brassworth server, shared with everyone on this property'
        : 'In this browser only. Download a backup to keep a copy elsewhere',
    ],
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Your sign-in and what you can do in {currentOrg.name}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            {rows.map(([term, detail]) => (
              <div key={term}>
                <dt className="text-sm text-muted-foreground">{term}</dt>
                <dd className="font-medium text-foreground">{detail}</dd>
              </div>
            ))}
          </dl>
          <Button
            variant="outline"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            <LogOut className="h-4 w-4 mr-2" aria-hidden />
            Sign out
          </Button>
        </CardContent>
      </Card>
      <DisplayNameForm key={user.name} currentName={user.name} />
      <ChangePasswordForm />
      {onServer && user.hasPassword && <TwoStepSignInCard />}
      <DeleteAccountCard />
    </div>
  );
}

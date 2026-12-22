import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { Organization, User, UserRole } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useRoles } from '@/contexts/RolesContext';
import { getRoleLabel } from '@/lib/auth/permissions';
import { cancelInvite, listInvites, type PendingInvite } from '@/lib/members/api';
import { getStorageProvider, isApiStorageTier } from '@/lib/storage';
import { Button } from '@/components/ui/button';
import { InviteLinkDialog } from './InviteLinkDialog';
import { InviteUserDialog } from './InviteUserDialog';
import { UserCard } from './UserCard';

interface Member {
  user: User;
  role: UserRole | null;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong.';

async function loadServerMembers(orgId: string): Promise<Member[]> {
  const provider = getStorageProvider();
  const [users, memberships] = await Promise.all([
    provider.getUsers(),
    provider.getMembershipsByOrg(orgId),
  ]);
  return memberships.flatMap(({ userId, role }) => {
    const user = users.find((u) => u.id === userId);
    return user ? [{ user, role: role ?? null }] : [];
  });
}

/** The people on a property, with inviting and, on a server, the invites still open. */
export function MemberList({ organization }: { organization: Organization }) {
  const { listUsers } = useAuth();
  const { getUserRole } = useRoles();
  const onServer = isApiStorageTier();
  const orgId = organization.id;
  const [serverMembers, setServerMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  // Local accounts are read while rendering; this re-reads them after a change.
  const [, setLocalChanges] = useState(0);

  const reload = useCallback(async () => {
    if (!onServer) return setLocalChanges((n) => n + 1);
    try {
      const [members, open] = await Promise.all([loadServerMembers(orgId), listInvites(orgId)]);
      setServerMembers(members);
      setInvites(open);
    } catch (error) {
      toast.error(`Could not load the people on this property. ${messageOf(error)}`);
    }
  }, [onServer, orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const members = onServer
    ? serverMembers
    : listUsers().map((user) => ({ user, role: getUserRole(user.id, orgId) }));

  const cancel = async (id: string) => {
    try {
      await cancelInvite(orgId, id);
      toast.success('Invite cancelled');
    } catch (error) {
      toast.error(messageOf(error));
    }
    await reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {onServer ? (
          <InviteLinkDialog organization={organization} onInvited={reload} />
        ) : (
          <InviteUserDialog onInvited={reload} />
        )}
      </div>
      {members.map(({ user, role }) => (
        <UserCard key={`${user.id}:${role}`} user={user} userRole={role} onChanged={reload} />
      ))}
      {invites.length > 0 && (
        <section aria-labelledby="open-invites" className="space-y-2">
          <h2 id="open-invites" className="font-semibold text-foreground">
            Invites not used yet
          </h2>
          <ul className="divide-y divide-border rounded-md border border-border">
            {invites.map((invite) => (
              <li key={invite.id} className="flex items-center justify-between gap-4 p-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate text-foreground">
                    {invite.email ?? 'Link without an address'} · {getRoleLabel(invite.role)}
                  </p>
                  <p className="text-muted-foreground">
                    From {invite.invitedBy}, expires{' '}
                    {new Date(invite.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Cancel invite for ${invite.email ?? getRoleLabel(invite.role)}`}
                  onClick={() => cancel(invite.id)}
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

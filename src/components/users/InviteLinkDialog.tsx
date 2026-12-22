import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { UserRole } from '@/types';
import { createInvite, type CreatedInvite, type InviteRole } from '@/lib/members/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RoleSelect } from './RoleSelect';

const INVITE_ROLES: UserRole[] = ['MANAGER', 'CONTRIBUTOR', 'VIEWER'];
const THIS_COMPUTER = new Set(['localhost', '127.0.0.1', '[::1]']);

interface InviteLinkDialogProps {
  organization: { id: string; name: string };
  onInvited: () => void;
}

/** Makes a single-use link on a server install. The link is shown only once. */
export function InviteLinkDialog({ organization, onInvited }: InviteLinkDialogProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('VIEWER');
  const [invite, setInvite] = useState<CreatedInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const link = invite && (invite.url ?? `${window.location.origin}/invite#${invite.token}`);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setEmail('');
    setRole('VIEWER');
    setInvite(null);
    setError(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsCreating(true);
    setError(null);
    try {
      setInvite(await createInvite(organization.id, role as InviteRole, email.trim()));
      onInvited();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create the invite.');
    } finally {
      setIsCreating(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it instead.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="h-4 w-4 mr-2" aria-hidden />
          Invite someone
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite someone to {organization.name}</DialogTitle>
          <DialogDescription>
            {link
              ? 'Send this link to the person. It works once, for 7 days, and is not shown again.'
              : 'You get a link to send them. Whoever opens it first can join, so send it privately.'}
          </DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Input
                readOnly
                aria-label="Invite link"
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <Button type="button" onClick={copy}>
                Copy
              </Button>
            </div>
            {invite.emailed && <p className="text-sm">It was also emailed to {email}.</p>}
            {email && !invite.emailed && (
              <p className="text-sm">It was not emailed, so send it yourself.</p>
            )}
            {!invite.url && (
              <p className="text-sm text-muted-foreground">
                {THIS_COMPUTER.has(window.location.hostname)
                  ? 'This link only opens on this computer. Open Brassworth at an address the other person can reach, or set PUBLIC_URL on the server, before inviting them.'
                  : `The other person must be able to reach ${window.location.host}.`}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="invite-role">Role</Label>
              <RoleSelect id="invite-role" value={role} onChange={setRole} roles={INVITE_ROLES} />
              <p className="text-sm text-muted-foreground">
                To make someone an admin, change their role after they join.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email (optional)</Label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <p className="text-sm text-muted-foreground">
                Labels the invite, and sends the link if email is set up on this server.
              </p>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={isCreating}>
                {isCreating ? 'Creating…' : 'Create link'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

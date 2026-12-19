import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';

const onServer = import.meta.env.VITE_STORAGE_PROVIDER === 'api';

const CONSEQUENCES = onServer
  ? 'Your account is removed from this server, and any property you alone belong to is deleted with everything in it. Properties you share stay with the other members. This cannot be undone.'
  : 'Your account is removed from this browser. The properties and items stay in this browser; delete them separately if you want them gone. This cannot be undone.';

/** Delete your own account, after confirming with your password. */
export function DeleteAccountCard() {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const confirm = async () => {
    setIsDeleting(true);
    try {
      await deleteAccount(password);
      toast.success('Account deleted');
      navigate('/');
    } catch (error) {
      // Wrong password, or the server refusing (e.g. you are a shared property's only admin).
      toast.error(error instanceof Error ? error.message : 'Could not delete your account.');
      setIsDeleting(false);
    }
  };

  return (
    <Card className="border-destructive/50">
      <CardHeader>
        <CardTitle>Delete account</CardTitle>
        <CardDescription>{CONSEQUENCES}</CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setPassword('');
          }}
        >
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Delete account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>{CONSEQUENCES}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="deleteAccountPassword">Current password</Label>
              <Input
                id="deleteAccountPassword"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
              <Button variant="destructive" disabled={!password || isDeleting} onClick={confirm}>
                {isDeleting ? 'Deleting…' : 'Delete my account'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

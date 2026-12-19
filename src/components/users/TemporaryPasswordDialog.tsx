import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface TemporaryPasswordDialogProps {
  /** Null keeps the dialog closed. */
  password: string | null;
  personName: string;
  onClose: () => void;
}

/** Shows a temporary password once. It is not stored anywhere it can be read again. */
export function TemporaryPasswordDialog({
  password,
  personName,
  onClose,
}: TemporaryPasswordDialogProps) {
  const copy = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy. Select the password and copy it instead.');
    }
  };

  return (
    <AlertDialog open={password !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Temporary password for {personName}</AlertDialogTitle>
          <AlertDialogDescription>
            Give this to {personName}. It is shown only once. They will be asked to choose their own
            password as soon as they sign in.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center gap-2">
          <code
            data-testid="temporary-password"
            className="flex-1 select-all break-all rounded-md bg-muted px-3 py-2 font-mono text-sm"
          >
            {password}
          </code>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            Copy
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onClose}>Done</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

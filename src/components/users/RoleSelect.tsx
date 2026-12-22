import { UserRole } from '@/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getRoleLabel, getRoleDescription } from '@/lib/auth/permissions';

interface RoleSelectProps {
  value: UserRole;
  onChange: (role: UserRole) => void;
  disabled?: boolean;
  /** The roles on offer. Every role by default. */
  roles?: UserRole[];
  /** Ties the trigger to a visible <Label htmlFor>. */
  id?: string;
  /** Names the trigger when there is no visible label. */
  'aria-label'?: string;
}

const ALL_ROLES: UserRole[] = ['ADMIN', 'MANAGER', 'VIEWER', 'CONTRIBUTOR'];

export function RoleSelect({
  value,
  onChange,
  disabled,
  roles = ALL_ROLES,
  id,
  'aria-label': ariaLabel,
}: RoleSelectProps) {
  return (
    <Select value={value} onValueChange={(val) => onChange(val as UserRole)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            <div className="flex flex-col">
              <span className="font-medium">{getRoleLabel(role)}</span>
              <span className="text-xs text-muted-foreground">{getRoleDescription(role)}</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from '@/components/ui/label';
import type { UserRole } from '@/types';
import { RoleSelect } from './RoleSelect';

const meta = {
  title: 'App/RoleSelect',
  component: RoleSelect,
  tags: ['autodocs'],
  args: { value: 'VIEWER', onChange: () => undefined },
} satisfies Meta<typeof RoleSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ disabled }: { disabled?: boolean }) {
  const [role, setRole] = useState<UserRole>('VIEWER');
  return (
    <div className="w-60 space-y-2">
      <Label id="story-role-label">Role</Label>
      <RoleSelect value={role} onChange={setRole} disabled={disabled} />
    </div>
  );
}

export const Default: Story = { render: () => <Controlled /> };

export const Disabled: Story = { render: () => <Controlled disabled /> };

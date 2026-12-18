import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordStrengthIndicator } from './PasswordStrengthIndicator';

const meta = {
  title: 'App/PasswordStrengthIndicator',
  component: PasswordStrengthIndicator,
  tags: ['autodocs'],
  args: { password: 'password1' },
} satisfies Meta<typeof PasswordStrengthIndicator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Weak: Story = {};

export const Fair: Story = { args: { password: 'Garage2024' } };

export const Strong: Story = { args: { password: 'kT9#vLq2!mZpX7' } };

export const WithoutFeedback: Story = { args: { password: 'abc', showFeedback: false } };

/** An empty password renders nothing. */
export const Empty: Story = { args: { password: '' } };

function TypeToTryDemo() {
  const [password, setPassword] = useState('');
  return (
    <div className="max-w-sm space-y-2">
      <Label htmlFor="story-password">Password</Label>
      <Input
        id="story-password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <PasswordStrengthIndicator password={password} />
    </div>
  );
}

export const TypeToTry: Story = { render: () => <TypeToTryDemo /> };

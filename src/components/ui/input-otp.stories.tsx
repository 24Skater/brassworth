import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from './input-otp';
import { Label } from './label';

// InputOTP's props are a render/children union that Storybook's arg typing
// cannot narrow, so stories drive a thin wrapper over the real components.
function Otp({
  length = 6,
  split = false,
  ...rest
}: {
  length?: number;
  split?: boolean;
  value?: string;
  disabled?: boolean;
  id?: string;
  onChange?: (value: string) => void;
  'aria-label'?: string;
}) {
  const half = length / 2;
  const slots = Array.from({ length }, (_, i) => i);
  return (
    <InputOTP maxLength={length} {...rest}>
      {split ? (
        <>
          <InputOTPGroup>
            {slots.slice(0, half).map((i) => (
              <InputOTPSlot key={i} index={i} />
            ))}
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            {slots.slice(half).map((i) => (
              <InputOTPSlot key={i} index={i} />
            ))}
          </InputOTPGroup>
        </>
      ) : (
        <InputOTPGroup>
          {slots.map((i) => (
            <InputOTPSlot key={i} index={i} />
          ))}
        </InputOTPGroup>
      )}
    </InputOTP>
  );
}

const meta = {
  title: 'UI/InputOTP',
  component: Otp,
  tags: ['autodocs'],
  args: { length: 6, 'aria-label': 'One-time code' },
} satisfies Meta<typeof Otp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithSeparator: Story = { args: { split: true } };

export const Prefilled: Story = { args: { value: '482' } };

export const FourDigitPin: Story = { args: { length: 4, 'aria-label': 'Door PIN' } };

export const Disabled: Story = { args: { disabled: true } };

function HouseholdInvite() {
  const [code, setCode] = useState('');
  return (
    <div className="space-y-2">
      <Label htmlFor="invite-code">Household invite code</Label>
      <Otp id="invite-code" split value={code} onChange={setCode} />
      <p className="text-sm text-muted-foreground">
        {code.length === 6
          ? 'Joining the Ramos household...'
          : 'Enter the 6-digit code from your invite email.'}
      </p>
    </div>
  );
}

export const HouseholdInviteCode: Story = { render: () => <HouseholdInvite /> };

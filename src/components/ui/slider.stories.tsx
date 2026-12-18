import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Label } from './label';
import { Slider } from './slider';

const meta = {
  title: 'UI/Slider',
  component: Slider,
  tags: ['autodocs'],
  args: { defaultValue: [40], max: 100, step: 1, 'aria-label': 'Value' },
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

function Labeled({
  id,
  label,
  initial,
  format,
  ...rest
}: {
  id: string;
  label: string;
  initial: number[];
  format: (v: number[]) => string;
} & Omit<React.ComponentProps<typeof Slider>, 'value' | 'onValueChange' | 'defaultValue'>) {
  const [value, setValue] = useState(initial);
  return (
    <div className="grid w-72 gap-3">
      <div className="flex justify-between">
        <Label id={id}>{label}</Label>
        <output aria-live="polite" className="text-sm text-muted-foreground">
          {format(value)}
        </output>
      </div>
      <Slider aria-labelledby={id} value={value} onValueChange={setValue} {...rest} />
    </div>
  );
}

export const SingleValue: Story = {
  render: (args) => (
    <Labeled
      id="reminder"
      label="Warranty reminder"
      initial={[30]}
      format={(v) => `${v[0]} days before`}
      {...args}
      max={90}
    />
  ),
};

export const Range: Story = {
  render: (args) => (
    <Labeled
      id="price"
      label="Purchase price"
      initial={[50, 400]}
      format={(v) => `$${v[0]} - $${v[1]}`}
      {...args}
      max={1000}
      step={10}
      minStepsBetweenThumbs={1}
    />
  ),
};

export const Disabled: Story = {
  render: (args) => (
    <Labeled
      id="locked"
      label="Insured value share"
      initial={[75]}
      format={(v) => `${v[0]}%`}
      {...args}
      disabled
    />
  ),
};

export const Steps: Story = {
  render: (args) => (
    <Labeled
      id="qty"
      label="Quantity on hand"
      initial={[5]}
      format={(v) => `${v[0]} units`}
      {...args}
      max={20}
      step={5}
    />
  ),
};

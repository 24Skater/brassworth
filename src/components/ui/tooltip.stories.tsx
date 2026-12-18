import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus, ScanLine, Trash2 } from 'lucide-react';
import { Button } from './button';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

const meta = {
  title: 'UI/Tooltip',
  component: Tooltip,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="flex min-h-40 items-center justify-center">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Tooltip {...args}>
      <TooltipTrigger asChild>
        <Button size="icon" variant="outline" aria-label="Add item">
          <Plus />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Add item</TooltipContent>
    </Tooltip>
  ),
};

export const OpenByDefault: Story = {
  args: { defaultOpen: true },
  render: Default.render,
};

export const Sides: Story = {
  args: { defaultOpen: true },
  decorators: [
    (Story) => (
      <div className="flex min-h-64 items-center justify-center gap-24">
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <>
      {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
        <Tooltip key={side} {...args}>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm">
              {side}
            </Button>
          </TooltipTrigger>
          <TooltipContent side={side}>Garage shelf B</TooltipContent>
        </Tooltip>
      ))}
    </>
  ),
};

export const IconToolbar: Story = {
  render: () => (
    <div className="flex gap-2">
      {[
        { label: 'Scan receipt', icon: ScanLine },
        { label: 'Add item', icon: Plus },
        { label: 'Delete item', icon: Trash2 },
      ].map(({ label, icon: Icon }) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={label}>
              <Icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  ),
};

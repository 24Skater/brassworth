import type { Meta, StoryObj } from '@storybook/react-vite';
import { Progress } from './progress';

const meta = {
  title: 'UI/Progress',
  component: Progress,
  tags: ['autodocs'],
  args: { value: 60, 'aria-label': 'Upload progress' },
  argTypes: { value: { control: { type: 'range', min: 0, max: 100, step: 1 } } },
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { value: 0 } };

export const Complete: Story = { args: { value: 100 } };

export const Thin: Story = { args: { className: 'h-1.5' } };

export const BudgetUsed: Story = {
  render: () => (
    <div className="grid max-w-md gap-4">
      {[
        { label: 'Garage insured value', used: 18400, cap: 25000 },
        { label: 'Shed insured value', used: 6200, cap: 7500 },
        { label: 'Church AV equipment', used: 11900, cap: 12000 },
      ].map(({ label, used, cap }) => (
        <div key={label} className="grid gap-1.5">
          <div className="flex justify-between text-sm">
            <span>{label}</span>
            <span className="text-muted-foreground">
              ${used.toLocaleString()} of ${cap.toLocaleString()}
            </span>
          </div>
          <Progress value={(used / cap) * 100} aria-label={label} />
        </div>
      ))}
    </div>
  ),
};

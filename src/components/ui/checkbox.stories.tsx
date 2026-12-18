import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox } from './checkbox';
import { Label } from './label';

const meta = {
  title: 'UI/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
  args: { id: 'cb', 'aria-label': 'Select item' },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Checked: Story = { args: { defaultChecked: true } };
export const Disabled: Story = { args: { disabled: true } };
export const DisabledChecked: Story = { args: { disabled: true, defaultChecked: true } };

export const WithLabel: Story = {
  args: { id: 'warranty', 'aria-label': undefined },
  render: (args) => (
    <div className="flex items-center gap-2">
      <Checkbox {...args} />
      <Label htmlFor="warranty">Has active warranty</Label>
    </div>
  ),
};

export const ShoppingChecklist: Story = {
  render: () => (
    <div className="space-y-2">
      {['Milwaukee M18 battery', 'Drill bit set', 'Safety glasses'].map((n, i) => (
        <div key={n} className="flex items-center gap-2">
          <Checkbox id={`w${i}`} defaultChecked={i === 0} />
          <Label htmlFor={`w${i}`}>{n}</Label>
        </div>
      ))}
    </div>
  ),
};

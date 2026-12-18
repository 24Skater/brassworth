import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox } from './checkbox';
import { Input } from './input';
import { Label } from './label';

const meta = {
  title: 'UI/Label',
  component: Label,
  tags: ['autodocs'],
  args: { children: 'Item name' },
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithInput: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="serial">Serial number</Label>
      <Input id="serial" placeholder="M18-2904-20" />
    </div>
  ),
};

export const Required: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="loc">
        Location <span className="text-destructive">*</span>
      </Label>
      <Input id="loc" required placeholder="Garage" />
    </div>
  ),
};

export const WithCheckbox: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Checkbox id="insured" />
      <Label htmlFor="insured">Covered by homeowner's insurance</Label>
    </div>
  ),
};

export const PeerDisabled: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Input id="locked" className="peer" disabled defaultValue="Archived item" />
      <Label htmlFor="locked">Archived items cannot be edited</Label>
    </div>
  ),
};

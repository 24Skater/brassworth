import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from './label';
import { Textarea } from './textarea';

const meta = {
  title: 'UI/Textarea',
  component: Textarea,
  tags: ['autodocs'],
  args: { 'aria-label': 'Notes', placeholder: 'Add notes about this item...' },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithLabel: Story = {
  render: () => (
    <div className="grid max-w-md gap-2">
      <Label htmlFor="notes">Item notes</Label>
      <Textarea
        id="notes"
        placeholder="Serial number, quirks, where the spare battery lives..."
        defaultValue="Spare M18 battery is in the second drawer of the workbench."
      />
    </div>
  ),
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'Archived item. Notes are read-only.' },
};

export const WithHelperText: Story = {
  render: () => (
    <div className="grid max-w-md gap-2">
      <Label htmlFor="insurance">Insurance claim description</Label>
      <Textarea id="insurance" rows={5} aria-describedby="insurance-help" />
      <p id="insurance-help" className="text-sm text-muted-foreground">
        Describe condition, accessories included, and any modifications.
      </p>
    </div>
  ),
};

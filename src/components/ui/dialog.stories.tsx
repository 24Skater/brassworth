import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';
import { Input } from './input';
import { Label } from './label';

const meta = {
  title: 'UI/Dialog',
  component: Dialog,
  tags: ['autodocs'],
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const Body = () => (
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Edit location</DialogTitle>
      <DialogDescription>Rename where this item is stored.</DialogDescription>
    </DialogHeader>
    <div className="grid gap-2">
      <Label htmlFor="loc-name">Location name</Label>
      <Input id="loc-name" defaultValue="Garage" />
    </div>
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="outline">Cancel</Button>
      </DialogClose>
      <Button>Save</Button>
    </DialogFooter>
  </DialogContent>
);

export const Default: Story = {
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Edit location</Button>
      </DialogTrigger>
      <Body />
    </Dialog>
  ),
};

export const OpenByDefault: Story = {
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false, height: '360px' } } },
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Edit location</Button>
      </DialogTrigger>
      <Body />
    </Dialog>
  ),
};

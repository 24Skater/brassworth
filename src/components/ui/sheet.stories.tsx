import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import { Input } from './input';
import { Label } from './label';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet';

const meta = {
  title: 'UI/Sheet',
  component: Sheet,
  tags: ['autodocs'],
} satisfies Meta<typeof Sheet>;

export default meta;
type Story = StoryObj<typeof meta>;

type Side = 'top' | 'right' | 'bottom' | 'left';

const EditItem = ({ side }: { side: Side }) => (
  <SheetContent side={side}>
    <SheetHeader>
      <SheetTitle>Edit item</SheetTitle>
      <SheetDescription>Update the details for your Milwaukee M18 drill.</SheetDescription>
    </SheetHeader>
    <div className="grid gap-4 py-4">
      <div className="grid gap-2">
        <Label htmlFor={`name-${side}`}>Name</Label>
        <Input id={`name-${side}`} defaultValue="Milwaukee M18 Fuel drill" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`loc-${side}`}>Location</Label>
        <Input id={`loc-${side}`} defaultValue="Garage" />
      </div>
    </div>
    <SheetFooter>
      <SheetClose asChild>
        <Button>Save changes</Button>
      </SheetClose>
    </SheetFooter>
  </SheetContent>
);

export const Default: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Edit item</Button>
      </SheetTrigger>
      <EditItem side="right" />
    </Sheet>
  ),
};

export const AllSides: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
        <Sheet key={side}>
          <SheetTrigger asChild>
            <Button variant="outline">Open {side}</Button>
          </SheetTrigger>
          <EditItem side={side} />
        </Sheet>
      ))}
    </div>
  ),
};

export const OpenRight: Story = {
  render: () => (
    <Sheet defaultOpen>
      <SheetTrigger asChild>
        <Button variant="outline">Edit item</Button>
      </SheetTrigger>
      <EditItem side="right" />
    </Sheet>
  ),
};

export const OpenLeft: Story = {
  render: () => (
    <Sheet defaultOpen>
      <SheetTrigger asChild>
        <Button variant="outline">Filters</Button>
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Filter items</SheetTitle>
          <SheetDescription>Narrow the list by location or category.</SheetDescription>
        </SheetHeader>
        <ul className="py-4 text-sm">
          <li>Garage</li>
          <li>Shed</li>
          <li>Power Tools</li>
        </ul>
      </SheetContent>
    </Sheet>
  ),
};

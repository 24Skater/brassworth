import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import { Input } from './input';
import { Label } from './label';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const meta = {
  title: 'UI/Popover',
  component: Popover,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="flex min-h-72 items-start justify-center pt-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

const QuickMove = () => (
  <PopoverContent className="w-80">
    <div className="grid gap-4">
      <div className="space-y-1">
        <h4 className="text-sm font-semibold">Move item</h4>
        <p className="text-sm text-muted-foreground">Update where the M18 drill is stored.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="move-location">New location</Label>
        <Input id="move-location" defaultValue="Garage" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="move-shelf">Shelf or bin</Label>
        <Input id="move-shelf" placeholder="Workbench, drawer 2" />
      </div>
      <Button size="sm">Save move</Button>
    </div>
  </PopoverContent>
);

export const Default: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Move item</Button>
      </PopoverTrigger>
      <QuickMove />
    </Popover>
  ),
};

export const OpenByDefault: Story = {
  render: () => (
    <Popover defaultOpen>
      <PopoverTrigger asChild>
        <Button variant="outline">Move item</Button>
      </PopoverTrigger>
      <QuickMove />
    </Popover>
  ),
};

export const Alignments: Story = {
  render: () => (
    <div className="flex gap-3">
      {(['start', 'center', 'end'] as const).map((align) => (
        <Popover key={align}>
          <PopoverTrigger asChild>
            <Button variant="secondary">Align {align}</Button>
          </PopoverTrigger>
          <PopoverContent align={align}>
            <p className="text-sm">Warranty expires in 41 days.</p>
          </PopoverContent>
        </Popover>
      ))}
    </div>
  ),
};

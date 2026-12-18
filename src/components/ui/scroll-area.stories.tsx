import type { Meta, StoryObj } from '@storybook/react-vite';
import { ScrollArea, ScrollBar } from './scroll-area';
import { Separator } from './separator';

const meta = {
  title: 'UI/ScrollArea',
  component: ScrollArea,
  tags: ['autodocs'],
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

const items = [
  'Milwaukee M18 Fuel drill',
  'DeWalt 7-1/4" circular saw',
  'Craftsman 5-drawer tool chest',
  'Werner 6 ft ladder',
  'Honda HRX217 lawn mower',
  'Stihl string trimmer',
  'Ryobi pressure washer',
  'Shop-Vac 16 gal',
  'Klein multimeter',
  'Husky torque wrench set',
  'Epson projector (church)',
  'Folding tables x6 (church)',
  'Behringer mixer (church)',
  'Honeywell dehumidifier',
];

export const Vertical: Story = {
  render: (args) => (
    <ScrollArea {...args} className="h-64 w-72 rounded-md border" tabIndex={0}>
      <div className="p-4">
        <h4 className="mb-3 text-sm font-medium">All items</h4>
        {items.map((name) => (
          <div key={name}>
            <div className="text-sm">{name}</div>
            <Separator className="my-2" />
          </div>
        ))}
      </div>
    </ScrollArea>
  ),
};

export const Horizontal: Story = {
  render: (args) => (
    <ScrollArea {...args} className="w-96 whitespace-nowrap rounded-md border" tabIndex={0}>
      <div className="flex w-max gap-3 p-4">
        {items.slice(0, 8).map((name) => (
          <figure key={name} className="w-36 shrink-0 rounded-md border p-3">
            <div className="h-20 rounded bg-muted" aria-hidden="true" />
            <figcaption className="mt-2 whitespace-normal text-xs">{name}</figcaption>
          </figure>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  ),
};

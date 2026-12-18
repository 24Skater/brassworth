import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Calculator, MapPin, Package, Plus } from 'lucide-react';
import { Button } from './button';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './command';

const meta = {
  title: 'UI/Command',
  component: Command,
  tags: ['autodocs'],
} satisfies Meta<typeof Command>;

export default meta;
type Story = StoryObj<typeof meta>;

const Items = () => (
  <>
    <CommandInput placeholder="Search items, locations..." aria-label="Search" />
    <CommandList>
      <CommandEmpty>No results found.</CommandEmpty>
      <CommandGroup heading="Items">
        <CommandItem>
          <Package className="mr-2 h-4 w-4" />
          Milwaukee M18 drill
        </CommandItem>
        <CommandItem>
          <Package className="mr-2 h-4 w-4" />
          Folding tables x4
        </CommandItem>
        <CommandItem disabled>
          <Package className="mr-2 h-4 w-4" />
          Archived: old saw
        </CommandItem>
      </CommandGroup>
      <CommandSeparator />
      <CommandGroup heading="Locations">
        <CommandItem>
          <MapPin className="mr-2 h-4 w-4" />
          Garage
        </CommandItem>
        <CommandItem>
          <MapPin className="mr-2 h-4 w-4" />
          Shed
        </CommandItem>
      </CommandGroup>
      <CommandGroup heading="Actions">
        <CommandItem>
          <Plus className="mr-2 h-4 w-4" />
          Add item
          <CommandShortcut>Ctrl N</CommandShortcut>
        </CommandItem>
        <CommandItem>
          <Calculator className="mr-2 h-4 w-4" />
          Value report
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </>
);

export const Inline: Story = {
  render: (args) => (
    <Command {...args} className="max-w-md rounded-lg border shadow-md">
      <Items />
    </Command>
  ),
};

export const Dialog: Story = {
  render: function Render() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Open command palette
        </Button>
        <CommandDialog open={open} onOpenChange={setOpen}>
          <Items />
        </CommandDialog>
      </>
    );
  },
};

export const DialogOpen: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <CommandDialog open onOpenChange={() => {}}>
      <Items />
    </CommandDialog>
  ),
};

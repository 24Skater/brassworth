import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { Button } from './button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';

const meta = {
  title: 'UI/Collapsible',
  component: Collapsible,
  tags: ['autodocs'],
} satisfies Meta<typeof Collapsible>;

export default meta;
type Story = StoryObj<typeof meta>;

const Garage = (args: React.ComponentProps<typeof Collapsible>) => {
  const [open, setOpen] = useState(args.defaultOpen ?? false);
  return (
    <Collapsible {...args} open={open} onOpenChange={setOpen} className="w-72 space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold">Garage (3 items)</h4>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Toggle Garage items">
            <ChevronsUpDown className="h-4 w-4" />
          </Button>
        </CollapsibleTrigger>
      </div>
      <div className="rounded-md border px-3 py-2 text-sm">Milwaukee M18 drill</div>
      <CollapsibleContent className="space-y-2">
        <div className="rounded-md border px-3 py-2 text-sm">Torque wrench</div>
        <div className="rounded-md border px-3 py-2 text-sm">Shop vac</div>
      </CollapsibleContent>
    </Collapsible>
  );
};

export const Closed: Story = { render: (args) => <Garage {...args} /> };
export const Open: Story = { render: (args) => <Garage {...args} defaultOpen /> };

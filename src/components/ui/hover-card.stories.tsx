import type { Meta, StoryObj } from '@storybook/react-vite';
import { MapPin, ShieldCheck } from 'lucide-react';
import { Badge } from './badge';
import { Button } from './button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './hover-card';

const meta = {
  title: 'UI/HoverCard',
  component: HoverCard,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="flex min-h-56 items-start justify-center pt-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

const ItemPreview = () => (
  <HoverCardContent className="w-72">
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">Milwaukee M18 Fuel Drill</h4>
      <p className="text-sm text-muted-foreground">
        Hammer drill/driver kit with two 5.0Ah batteries. Bought at Home Depot, March 2023.
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Garage
        <Badge variant="secondary">Power Tools</Badge>
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Warranty to Mar 2028
      </div>
    </div>
  </HoverCardContent>
);

export const Default: Story = {
  render: () => (
    <HoverCard>
      <HoverCardTrigger asChild>
        <Button variant="link">M18 Fuel Drill</Button>
      </HoverCardTrigger>
      <ItemPreview />
    </HoverCard>
  ),
};

export const OpenByDefault: Story = {
  render: () => (
    <HoverCard defaultOpen>
      <HoverCardTrigger asChild>
        <Button variant="link">M18 Fuel Drill</Button>
      </HoverCardTrigger>
      <ItemPreview />
    </HoverCard>
  ),
};

export const LocationPreview: Story = {
  render: () => (
    <HoverCard defaultOpen>
      <HoverCardTrigger asChild>
        <Button variant="link">Shed</Button>
      </HoverCardTrigger>
      <HoverCardContent align="start" side="right">
        <p className="text-sm font-semibold">Shed</p>
        <p className="text-sm text-muted-foreground">
          14 items: lawn mower, hedge trimmer, ladder, and seasonal gear.
        </p>
      </HoverCardContent>
    </HoverCard>
  ),
};

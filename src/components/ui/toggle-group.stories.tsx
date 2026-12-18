import type { Meta, StoryObj } from '@storybook/react-vite';
import { LayoutGrid, List, Rows3 } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from './toggle-group';

const meta = {
  title: 'UI/ToggleGroup',
  component: ToggleGroup,
  tags: ['autodocs'],
  argTypes: {
    variant: { control: 'select', options: ['default', 'outline'] },
    size: { control: 'select', options: ['default', 'sm', 'lg'] },
  },
} satisfies Meta<typeof ToggleGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleSelect: Story = {
  args: { type: 'single', defaultValue: 'grid', variant: 'outline', 'aria-label': 'Item layout' },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="grid" aria-label="Grid view">
        <LayoutGrid className="h-4 w-4" />
      </ToggleGroupItem>
      <ToggleGroupItem value="list" aria-label="List view">
        <List className="h-4 w-4" />
      </ToggleGroupItem>
      <ToggleGroupItem value="compact" aria-label="Compact view">
        <Rows3 className="h-4 w-4" />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
};

export const MultiSelect: Story = {
  args: {
    type: 'multiple',
    defaultValue: ['garage', 'shed'],
    variant: 'outline',
    'aria-label': 'Locations to show',
  },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="garage">Garage</ToggleGroupItem>
      <ToggleGroupItem value="shed">Shed</ToggleGroupItem>
      <ToggleGroupItem value="church">Church Office</ToggleGroupItem>
    </ToggleGroup>
  ),
};

export const Sizes: Story = {
  args: { type: 'single', defaultValue: 'owned', variant: 'outline', 'aria-label': 'Inventory' },
  render: (args) => (
    <div className="grid gap-3">
      {(['sm', 'default', 'lg'] as const).map((size) => (
        <ToggleGroup key={size} {...args} size={size} aria-label={`Inventory (${size})`}>
          <ToggleGroupItem value="owned">Owned</ToggleGroupItem>
          <ToggleGroupItem value="wishlist">Wishlist</ToggleGroupItem>
        </ToggleGroup>
      ))}
    </div>
  ),
};

export const DefaultVariant: Story = {
  args: { type: 'single', defaultValue: 'owned', 'aria-label': 'Inventory' },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="owned">Owned</ToggleGroupItem>
      <ToggleGroupItem value="wishlist">Wishlist</ToggleGroupItem>
    </ToggleGroup>
  ),
};

export const Disabled: Story = {
  args: { type: 'single', disabled: true, variant: 'outline', 'aria-label': 'Locked filter' },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="a">Owned</ToggleGroupItem>
      <ToggleGroupItem value="b">Wishlist</ToggleGroupItem>
    </ToggleGroup>
  ),
};

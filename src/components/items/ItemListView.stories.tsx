import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { BROKEN_SAW, DRILL } from '@/stories/appFixtures';
import { ItemListView } from './ItemListView';

const meta = {
  title: 'App/ItemListView',
  component: ItemListView,
  tags: ['autodocs'],
  args: {
    item: DRILL,
    categoryName: 'Power tools',
    locationName: 'Garage',
    onView: fn(),
    onArchive: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof ItemListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoBrand: Story = { args: { item: { ...DRILL, brand: undefined } } };

export const Damaged: Story = { args: { item: BROKEN_SAW } };

export const Stacked: Story = {
  render: (args) => (
    <div className="space-y-2">
      <ItemListView {...args} />
      <ItemListView {...args} item={BROKEN_SAW} />
    </div>
  ),
};

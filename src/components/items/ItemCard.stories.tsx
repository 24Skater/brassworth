import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { BROKEN_SAW, DRILL, SOCKETS } from '@/stories/appFixtures';
import { ItemCard } from './ItemCard';

const meta = {
  title: 'App/ItemCard',
  component: ItemCard,
  tags: ['autodocs'],
  args: {
    item: DRILL,
    categoryName: 'Power tools',
    locationName: 'Garage',
    onView: fn(),
    onArchive: fn(),
    onDelete: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ItemCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Quantity: Story = { args: { item: SOCKETS } };

export const Loaned: Story = { args: { status: 'LOANED' } };

export const Overdue: Story = { args: { status: 'LOANED', overdue: true } };

export const Damaged: Story = { args: { item: BROKEN_SAW, status: 'BROKEN' } };

export const Selectable: Story = { args: { onToggleSelect: fn(), selected: false } };

export const Selected: Story = { args: { onToggleSelect: fn(), selected: true } };

export const Archived: Story = { args: { item: { ...DRILL, isArchived: true } } };

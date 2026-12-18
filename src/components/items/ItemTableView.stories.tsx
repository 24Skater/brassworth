import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { getCategoryName, getLocationName, ITEMS } from '@/stories/appFixtures';
import { ItemTableView } from './ItemTableView';

const meta = {
  title: 'App/ItemTableView',
  component: ItemTableView,
  tags: ['autodocs'],
  args: {
    items: ITEMS,
    getCategoryName,
    getLocationName,
    onView: fn(),
    onArchive: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof ItemTableView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SingleRow: Story = { args: { items: ITEMS.slice(0, 1) } };

export const Empty: Story = { args: { items: [] } };

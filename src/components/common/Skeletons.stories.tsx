import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  DashboardCardSkeleton,
  DashboardSkeleton,
  ItemCardSkeleton,
  ItemListSkeleton,
  ItemsGridSkeleton,
  ItemTableSkeleton,
} from './Skeletons';

const meta = {
  title: 'App/Skeletons',
  component: DashboardSkeleton,
  tags: ['autodocs'],
} satisfies Meta<typeof DashboardSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dashboard: Story = {};

export const DashboardCard: Story = {
  render: () => (
    <div className="max-w-xs">
      <DashboardCardSkeleton />
    </div>
  ),
};

export const ItemCard: Story = {
  render: () => (
    <div className="max-w-xs">
      <ItemCardSkeleton />
    </div>
  ),
};

export const ItemsGrid: Story = { render: () => <ItemsGridSkeleton count={3} /> };

export const ItemList: Story = { render: () => <ItemListSkeleton count={3} /> };

export const ItemTable: Story = { render: () => <ItemTableSkeleton count={4} /> };

import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ItemStatus } from '@/types';
import { ItemStatusBadge } from './ItemStatusBadge';

const STATUSES: ItemStatus[] = ['IN_POSSESSION', 'LOANED', 'IN_REPAIR', 'BROKEN', 'SOLD', 'LOST'];

const meta = {
  title: 'App/ItemStatusBadge',
  component: ItemStatusBadge,
  tags: ['autodocs'],
  args: { status: 'LOANED' },
  argTypes: { status: { control: 'select', options: STATUSES } },
} satisfies Meta<typeof ItemStatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Overdue: Story = { args: { status: 'LOANED', overdue: true } };

export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {STATUSES.map((status) => (
        <ItemStatusBadge key={status} status={status} />
      ))}
      <ItemStatusBadge status="LOANED" overdue />
    </div>
  ),
};

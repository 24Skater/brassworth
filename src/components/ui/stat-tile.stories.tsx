import type { Meta, StoryObj } from '@storybook/react-vite';
import { DollarSign, MapPin, Package, ShieldAlert } from 'lucide-react';
import { StatTile } from './stat-tile';

const meta = {
  title: 'UI/StatTile',
  component: StatTile,
  tags: ['autodocs'],
  args: { label: 'Total items', value: '1,284', icon: <Package /> },
  decorators: [(Story) => <div className="max-w-xs">{Story()}</div>],
} satisfies Meta<typeof StatTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TrendUp: Story = {
  args: {
    label: 'Insured value',
    value: '$48,200',
    icon: <DollarSign />,
    delta: { value: '+12%', trend: 'up' },
    description: 'vs last quarter',
  },
};

export const TrendDown: Story = {
  args: {
    label: 'Items on loan',
    value: '9',
    delta: { value: '-3', trend: 'down' },
    description: 'since last month',
  },
};

export const TrendFlat: Story = {
  args: {
    label: 'Locations',
    value: '12',
    icon: <MapPin />,
    delta: { value: '0', trend: 'flat' },
    description: 'no new rooms added',
  },
};

export const Loading: Story = { args: { loading: true } };

export const Dashboard: Story = {
  decorators: [(Story) => <div className="max-w-none">{Story()}</div>],
  render: () => (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile label="Total items" value="1,284" icon={<Package />} />
      <StatTile
        label="Insured value"
        value="$48,200"
        icon={<DollarSign />}
        delta={{ value: '+12%', trend: 'up' }}
      />
      <StatTile label="Locations" value="12" icon={<MapPin />} />
      <StatTile
        label="Warranties expiring"
        value="3"
        icon={<ShieldAlert />}
        description="in the next 30 days"
      />
    </div>
  ),
};

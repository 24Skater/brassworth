import type { Meta, StoryObj } from '@storybook/react-vite';
import { ValueBreakdown } from './ValueBreakdown';

const meta = {
  title: 'App/ValueBreakdown',
  component: ValueBreakdown,
  tags: ['autodocs'],
  args: {
    byCategory: [
      { key: 'IT equipment', count: 4, purchaseTotal: 3890, currentTotal: 2410.5 },
      { key: 'Power tools', count: 12, purchaseTotal: 2150, currentTotal: 1633.25 },
      { key: 'Sound and lighting', count: 3, purchaseTotal: 640, currentTotal: 410 },
    ],
    byLocation: [
      { key: 'Garage', count: 12, purchaseTotal: 2150, currentTotal: 1633.25 },
      { key: 'Home office', count: 4, purchaseTotal: 3890, currentTotal: 2410.5 },
      { key: 'Sanctuary closet', count: 3, purchaseTotal: 640, currentTotal: 410 },
    ],
    byBrand: [
      { key: 'Lenovo', count: 2, purchaseTotal: 2498, currentTotal: 1700 },
      { key: 'Milwaukee', count: 1, purchaseTotal: 189, currentTotal: 150 },
    ],
  },
} satisfies Meta<typeof ValueBreakdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SingleItemGroups: Story = {
  args: {
    byCategory: [{ key: 'Power tools', count: 1, purchaseTotal: 189, currentTotal: 189 }],
    byLocation: [{ key: 'Garage', count: 1, purchaseTotal: 189, currentTotal: 189 }],
    byBrand: [],
  },
};

export const Empty: Story = { args: { byCategory: [], byLocation: [], byBrand: [] } };

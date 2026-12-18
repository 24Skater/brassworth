import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppProviders } from '@/stories/AppProviders';
import { DRILL, DRILL_HISTORY } from '@/stories/appFixtures';
import { ItemValueSummary } from './ItemValueSummary';

/** Reads the item and its history from storage, which AppProviders seeds. */
const meta = {
  title: 'App/ItemValueSummary',
  component: ItemValueSummary,
  tags: ['autodocs'],
  args: { itemId: DRILL.id },
  decorators: [
    (Story) => (
      <AppProviders events={DRILL_HISTORY}>
        <Story />
      </AppProviders>
    ),
  ],
} satisfies Meta<typeof ItemValueSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRepairs: Story = {};

export const NoHistory: Story = {
  decorators: [
    (Story) => (
      <AppProviders events={[]}>
        <Story />
      </AppProviders>
    ),
  ],
};

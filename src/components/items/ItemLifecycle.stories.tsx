import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { AppProviders } from '@/stories/AppProviders';
import { DRILL, DRILL_HISTORY, DRILL_LOANED, ORG } from '@/stories/appFixtures';
import type { ItemEvent } from '@/types';
import { ItemLifecycle } from './ItemLifecycle';

const withEvents =
  (events: ItemEvent[]): Decorator =>
  (Story) => (
    <AppProviders events={events}>
      <Story />
    </AppProviders>
  );

/** The app's item timeline. It records and reads events through real storage. */
const meta = {
  title: 'App/Timeline (ItemLifecycle)',
  component: ItemLifecycle,
  tags: ['autodocs'],
  args: { itemId: DRILL.id, organizationId: ORG.id },
  decorators: [withEvents(DRILL_HISTORY)],
} satisfies Meta<typeof ItemLifecycle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OverdueLoan: Story = {};

export const LoanedOnTime: Story = { decorators: [withEvents(DRILL_LOANED)] };

export const NoHistory: Story = { decorators: [withEvents([])] };

export const RecordDialogOpen: Story = {
  decorators: [withEvents(DRILL_LOANED)],
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: /record/i }));
  },
};

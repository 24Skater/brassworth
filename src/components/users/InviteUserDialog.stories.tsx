import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { AppProviders } from '@/stories/AppProviders';
import { InviteUserDialog } from './InviteUserDialog';

const meta = {
  title: 'App/InviteUserDialog',
  component: InviteUserDialog,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <AppProviders role="ADMIN">
        <Story />
      </AppProviders>
    ),
  ],
} satisfies Meta<typeof InviteUserDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: /invite user/i })
    );
  },
};

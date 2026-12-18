import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppProviders } from '@/stories/AppProviders';
import type { UserRole } from '@/types';
import { AccountSettings } from './AccountSettings';
import { AppearanceSettings } from './AppearanceSettings';

const asRole =
  (role: UserRole) =>
  (Story: () => React.JSX.Element): React.JSX.Element => (
    <AppProviders role={role}>
      <div className="max-w-3xl">
        <Story />
      </div>
    </AppProviders>
  );

/** The Settings panels every user can open. Uses the real Auth, Organization and Roles providers. */
const meta = {
  title: 'App/Settings',
  component: AccountSettings,
} satisfies Meta<typeof AccountSettings>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AccountAsAdmin: Story = { decorators: [asRole('ADMIN')] };

export const AccountAsViewer: Story = { decorators: [asRole('VIEWER')] };

export const Appearance: Story = {
  decorators: [asRole('ADMIN')],
  render: () => <AppearanceSettings />,
};

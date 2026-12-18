import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppProviders } from '@/stories/AppProviders';
import { CURRENT_USER, OTHER_USER } from '@/stories/appFixtures';
import type { UserRole } from '@/types';
import { UserCard } from './UserCard';

const asRole =
  (role: UserRole) =>
  (Story: () => React.JSX.Element): React.JSX.Element => (
    <AppProviders role={role}>
      <div className="max-w-2xl">
        <Story />
      </div>
    </AppProviders>
  );

/** Uses the real Auth, Organization and Roles providers; the signed-in user is Dana Whitfield. */
const meta = {
  title: 'App/UserCard',
  component: UserCard,
  tags: ['autodocs'],
  args: { user: OTHER_USER, userRole: 'CONTRIBUTOR' },
} satisfies Meta<typeof UserCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An admin looking at someone else: role picker and Remove User are shown. */
export const AdminManagingMember: Story = { decorators: [asRole('ADMIN')] };

export const CurrentUser: Story = {
  args: { user: CURRENT_USER, userRole: 'ADMIN' },
  decorators: [asRole('ADMIN')],
};

/** Without canManageUsers the role is a plain label. */
export const ReadOnlyViewer: Story = { decorators: [asRole('VIEWER')] };

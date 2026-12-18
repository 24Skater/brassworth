import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppProviders } from '@/stories/AppProviders';
import { Navigation } from './Navigation';

/**
 * Real Auth, Organization and Roles providers with seeded data. Routes are not
 * mounted, so no link is highlighted as active. The mobile menu shows below 768px.
 */
const meta = {
  title: 'App/Navigation',
  component: Navigation,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Navigation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Admins can manage users and the organisation, so Settings is listed. */
export const Admin: Story = {
  decorators: [
    (Story) => (
      <AppProviders role="ADMIN">
        <Story />
      </AppProviders>
    ),
  ],
};

/** Viewers have no Settings link. */
export const Viewer: Story = {
  decorators: [
    (Story) => (
      <AppProviders role="VIEWER">
        <Story />
      </AppProviders>
    ),
  ],
};

export const Mobile: Story = {
  ...Admin,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

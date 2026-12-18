import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { ThemeProvider } from './ThemeProvider';
import { ThemeToggle } from './ThemeToggle';

/**
 * ThemeProvider writes light/dark onto <html>, the same element the toolbar
 * theme switch drives. It starts from the toolbar's current mode and uses its
 * own storage key, so it never reads or writes the app's saved theme.
 */
const meta = {
  title: 'App/ThemeToggle',
  component: ThemeToggle,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <ThemeProvider
        storageKey="storybook-theme"
        defaultTheme={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}
      >
        <Story />
      </ThemeProvider>
    ),
  ],
} satisfies Meta<typeof ThemeToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const MenuOpen: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: /toggle theme/i })
    );
  },
};

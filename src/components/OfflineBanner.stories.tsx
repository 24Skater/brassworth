import type { Meta, StoryObj } from '@storybook/react-vite';
import { OfflineBanner } from './OfflineBanner';

const meta = {
  title: 'App/OfflineBanner',
  component: OfflineBanner,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Shown only when the browser is offline AND the app runs against the server tier (VITE_STORAGE_PROVIDER=api). Storybook runs local-first, so the component correctly renders nothing here.',
      },
    },
  },
} satisfies Meta<typeof OfflineBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Local-first mode: even with the network down, writes still succeed, so no banner. */
export const LocalFirstRendersNothing: Story = {
  render: () => (
    <div>
      <OfflineBanner />
      <p className="text-sm text-muted-foreground">
        The banner is hidden in local-first mode, online or offline.
      </p>
    </div>
  ),
};

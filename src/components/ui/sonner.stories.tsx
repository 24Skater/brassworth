import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeProvider } from '../ThemeProvider';
import { Button } from './button';
import { Toaster, toast } from './sonner';

const meta = {
  title: 'UI/Sonner',
  component: Toaster,
  tags: ['autodocs'],
  // Toaster calls useTheme(), which throws without a ThemeProvider.
  decorators: [
    (Story) => (
      <ThemeProvider defaultTheme="light" storageKey="storybook-sonner-theme">
        <Story />
      </ThemeProvider>
    ),
  ],
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <>
      <Toaster {...args} />
      <Button variant="outline" onClick={() => toast('Item moved to the Shed')}>
        Show toast
      </Button>
    </>
  ),
};

export const Variants: Story = {
  render: (args) => (
    <>
      <Toaster {...args} />
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            toast.success('Item saved', { description: 'Milwaukee M18 drill added to Garage.' })
          }
        >
          Success
        </Button>
        <Button
          variant="destructive"
          onClick={() =>
            toast.error('Could not upload receipt', {
              description: 'The file is larger than 10 MB.',
            })
          }
        >
          Error
        </Button>
        <Button variant="secondary" onClick={() => toast.info('Warranty expires in 41 days')}>
          Info
        </Button>
        <Button variant="secondary" onClick={() => toast.warning('Insured value exceeds limit')}>
          Warning
        </Button>
      </div>
    </>
  ),
};

export const WithAction: Story = {
  render: (args) => (
    <>
      <Toaster {...args} />
      <Button
        variant="outline"
        onClick={() =>
          toast('Item deleted', {
            description: 'DeWalt circular saw removed.',
            action: { label: 'Undo', onClick: () => toast.success('Item restored') },
          })
        }
      >
        Delete item
      </Button>
    </>
  ),
};

export const Promise: Story = {
  render: (args) => (
    <>
      <Toaster {...args} />
      <div className="flex gap-2">
        <Button
          onClick={() =>
            toast.promise(new globalThis.Promise((resolve) => setTimeout(resolve, 1800)), {
              loading: 'Scanning receipt...',
              success: 'Receipt matched to Home Depot purchase',
              error: 'Scan failed',
            })
          }
        >
          Scan receipt
        </Button>
        <Button
          variant="destructive"
          onClick={() =>
            toast.promise(
              new globalThis.Promise((_, reject) => setTimeout(() => reject(new Error()), 1800)),
              {
                loading: 'Syncing inventory...',
                success: 'Synced',
                error: 'Sync failed. Check your connection.',
              }
            )
          }
        >
          Sync (fails)
        </Button>
      </div>
    </>
  ),
};

export const Positions: Story = {
  args: { position: 'top-center' },
  render: (args) => (
    <>
      <Toaster {...args} />
      <Button variant="outline" onClick={() => toast('Moved to top-center')}>
        Show toast
      </Button>
    </>
  ),
};

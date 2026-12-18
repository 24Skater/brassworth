import type { Meta, StoryObj } from '@storybook/react-vite';
import { SkipLink } from './SkipLink';

const meta = {
  title: 'App/SkipLink',
  component: SkipLink,
  tags: ['autodocs'],
} satisfies Meta<typeof SkipLink>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Invisible until it takes keyboard focus: click here, then press Tab. */
export const Default: Story = {
  render: () => (
    <div className="relative min-h-24">
      <SkipLink />
      <p className="text-sm text-muted-foreground">Click in this area, then press Tab.</p>
      <main id="main-content" tabIndex={-1} className="mt-4">
        Main content
      </main>
    </div>
  ),
};

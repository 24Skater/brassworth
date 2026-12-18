import type { Meta, StoryObj } from '@storybook/react-vite';
import { ErrorBoundary } from './ErrorBoundary';

function Bomb(): never {
  throw new Error('Could not load the item list');
}

const meta = {
  title: 'App/ErrorBoundary',
  component: ErrorBoundary,
  tags: ['autodocs'],
  args: { children: null },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ErrorBoundary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {
  render: () => (
    <ErrorBoundary>
      <p className="p-6">Everything is working.</p>
    </ErrorBoundary>
  ),
};

/** The child throws while rendering, so the default fallback card is shown. */
export const ChildThrows: Story = {
  render: () => (
    <ErrorBoundary>
      <Bomb />
    </ErrorBoundary>
  ),
};

export const CustomFallback: Story = {
  render: () => (
    <ErrorBoundary fallback={<p className="p-6 text-destructive">This panel failed to load.</p>}>
      <Bomb />
    </ErrorBoundary>
  ),
};

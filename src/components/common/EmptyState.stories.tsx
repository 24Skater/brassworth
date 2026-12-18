import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Package, SearchX } from 'lucide-react';
import { EmptyState } from './EmptyState';

const meta = {
  title: 'App/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
  args: {
    title: 'No items yet',
    description: 'Add your first item to start tracking what you own and where it lives.',
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithIconAndAction: Story = {
  args: { icon: Package, action: { label: 'Add item', onClick: fn() } },
};

export const NoSearchResults: Story = {
  args: {
    icon: SearchX,
    title: 'Nothing matches "M18"',
    description: 'Try a different word, or clear the filters.',
    action: { label: 'Clear filters', onClick: fn() },
  },
};

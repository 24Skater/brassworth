import type { Meta, StoryObj } from '@storybook/react-vite';
import { Spinner } from './spinner';

const meta = {
  title: 'UI/Spinner',
  component: Spinner,
  tags: ['autodocs'],
  argTypes: { size: { control: 'select', options: ['sm', 'default', 'lg'] } },
} satisfies Meta<typeof Spinner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-4">
      <Spinner {...args} size="sm" />
      <Spinner {...args} />
      <Spinner {...args} size="lg" />
    </div>
  ),
};

export const WithVisibleText: Story = {
  args: { size: 'sm', label: 'Uploading receipt' },
  render: (args) => (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner {...args} />
      <span aria-hidden="true">Uploading receipt…</span>
    </div>
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';

const meta = {
  title: 'UI/Badge',
  component: Badge,
  tags: ['autodocs'],
  args: { children: 'Power Tools' },
  argTypes: {
    variant: { control: 'select', options: ['default', 'secondary', 'destructive', 'outline'] },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {(['default', 'secondary', 'outline', 'destructive'] as const).map((v) => (
        <Badge key={v} {...args} variant={v}>
          {v}
        </Badge>
      ))}
    </div>
  ),
};

export const ItemStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge>In warranty</Badge>
      <Badge variant="secondary">Garage</Badge>
      <Badge variant="outline">Power Tools</Badge>
      <Badge variant="destructive">Warranty expired</Badge>
    </div>
  ),
};

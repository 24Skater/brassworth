import type { Meta, StoryObj } from '@storybook/react-vite';
import { Heart, Star } from 'lucide-react';
import { Toggle } from './toggle';

const meta = {
  title: 'UI/Toggle',
  component: Toggle,
  tags: ['autodocs'],
  args: { 'aria-label': 'Favorite item', children: <Star className="h-4 w-4" /> },
  argTypes: {
    variant: { control: 'select', options: ['default', 'outline'] },
    size: { control: 'select', options: ['default', 'sm', 'lg'] },
  },
} satisfies Meta<typeof Toggle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Outline: Story = { args: { variant: 'outline' } };

export const Pressed: Story = { args: { defaultPressed: true, variant: 'outline' } };

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      {(['sm', 'default', 'lg'] as const).map((size) => (
        <Toggle
          key={size}
          {...args}
          size={size}
          variant="outline"
          aria-label={`Favorite (${size})`}
        >
          <Star className="h-4 w-4" />
        </Toggle>
      ))}
    </div>
  ),
};

export const WithText: Story = {
  args: {
    variant: 'outline',
    'aria-label': undefined,
    children: (
      <>
        <Heart className="mr-2 h-4 w-4" /> Add to wishlist
      </>
    ),
  },
};

export const Disabled: Story = { args: { disabled: true, variant: 'outline' } };

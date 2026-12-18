import type { Meta, StoryObj } from '@storybook/react-vite';
import { Separator } from './separator';

const meta = {
  title: 'UI/Separator',
  component: Separator,
  tags: ['autodocs'],
  argTypes: { orientation: { control: 'inline-radio', options: ['horizontal', 'vertical'] } },
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: (args) => (
    <div className="max-w-sm">
      <h4 className="text-sm font-medium">Milwaukee M18 drill</h4>
      <p className="text-sm text-muted-foreground">Power Tools in the Garage</p>
      <Separator {...args} className="my-4" />
      <p className="text-sm">Warranty valid until March 2028.</p>
    </div>
  ),
};

export const Vertical: Story = {
  args: { orientation: 'vertical' },
  render: (args) => (
    <div className="flex h-5 items-center gap-4 text-sm">
      <span>Garage</span>
      <Separator {...args} />
      <span>38 items</span>
      <Separator {...args} />
      <span>$9,420</span>
    </div>
  ),
};

export const Semantic: Story = {
  args: { decorative: false },
  render: (args) => (
    <div className="max-w-sm">
      <p className="text-sm">Owned items</p>
      <Separator {...args} className="my-3" />
      <p className="text-sm">Wishlist</p>
    </div>
  ),
};

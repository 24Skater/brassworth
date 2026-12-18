import type { Meta, StoryObj } from '@storybook/react-vite';
import { AspectRatio } from './aspect-ratio';

const meta = {
  title: 'UI/AspectRatio',
  component: AspectRatio,
  tags: ['autodocs'],
  args: { ratio: 16 / 9 },
} satisfies Meta<typeof AspectRatio>;

export default meta;
type Story = StoryObj<typeof meta>;

const Placeholder = ({ label }: { label: string }) => (
  <div className="flex h-full w-full items-center justify-center rounded-md bg-muted text-sm text-muted-foreground">
    {label}
  </div>
);

export const Widescreen: Story = {
  render: (args) => (
    <div className="w-80">
      <AspectRatio {...args}>
        <Placeholder label="Item photo 16:9" />
      </AspectRatio>
    </div>
  ),
};

export const Square: Story = {
  args: { ratio: 1 },
  render: (args) => (
    <div className="w-48">
      <AspectRatio {...args}>
        <Placeholder label="Item thumbnail 1:1" />
      </AspectRatio>
    </div>
  ),
};

export const ReceiptPortrait: Story = {
  args: { ratio: 3 / 4 },
  render: (args) => (
    <div className="w-48">
      <AspectRatio {...args}>
        <Placeholder label="Receipt scan 3:4" />
      </AspectRatio>
    </div>
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { LazyImage } from './LazyImage';

// Inline SVG so the story needs no network.
const PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#d6301f"/><text x="160" y="108" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">M18 drill</text></svg>'
  );

const meta = {
  title: 'App/LazyImage',
  component: LazyImage,
  tags: ['autodocs'],
  args: { src: PHOTO, alt: 'Milwaukee M18 drill on a workbench', className: 'rounded-md' },
} satisfies Meta<typeof LazyImage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const BrokenSource: Story = {
  args: { src: 'about:blank#missing.png', alt: 'Missing photo of a socket set' },
};

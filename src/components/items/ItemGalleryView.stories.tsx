import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { BROKEN_SAW, DRILL } from '@/stories/appFixtures';
import { ItemGalleryView } from './ItemGalleryView';

/** No photos are stored for the fixture items, so the placeholder icon is shown. */
const meta = {
  title: 'App/ItemGalleryView',
  component: ItemGalleryView,
  tags: ['autodocs'],
  args: {
    item: DRILL,
    categoryName: 'Power tools',
    onView: fn(),
    onArchive: fn(),
    onDelete: fn(),
  },
  decorators: [
    (Story) => (
      <div className="w-56">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ItemGalleryView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Damaged: Story = { args: { item: BROKEN_SAW } };

export const Grid: Story = {
  decorators: [
    () => (
      <div className="grid w-full max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
        <ItemGalleryView
          item={DRILL}
          categoryName="Power tools"
          onView={fn()}
          onArchive={fn()}
          onDelete={fn()}
        />
        <ItemGalleryView
          item={BROKEN_SAW}
          categoryName="Power tools"
          onView={fn()}
          onArchive={fn()}
          onDelete={fn()}
        />
      </div>
    ),
  ],
};

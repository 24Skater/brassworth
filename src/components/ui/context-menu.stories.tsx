import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from './context-menu';

const meta = {
  title: 'UI/ContextMenu',
  component: ContextMenu,
  tags: ['autodocs'],
} satisfies Meta<typeof ContextMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

const Area = () => (
  <ContextMenuTrigger className="flex h-32 w-72 items-center justify-center rounded-md border border-dashed text-sm">
    Right-click the Milwaukee M18 drill
  </ContextMenuTrigger>
);

export const Default: Story = {
  render: (args) => (
    <ContextMenu {...args}>
      <Area />
      <ContextMenuContent className="w-56">
        <ContextMenuLabel>Item</ContextMenuLabel>
        <ContextMenuItem>
          Edit <ContextMenuShortcut>E</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem>Duplicate</ContextMenuItem>
        <ContextMenuItem disabled>Move (no locations)</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem className="text-destructive">Delete</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
};

export const WithSubmenuCheckboxRadio: Story = {
  render: (args) => (
    <ContextMenu {...args}>
      <Area />
      <ContextMenuContent className="w-56">
        <ContextMenuSub>
          <ContextMenuSubTrigger>Move to</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem>Garage</ContextMenuItem>
            <ContextMenuItem>Shed</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem checked>Add to wishlist</ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem>Mark as loaned</ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuRadioGroup value="power">
          <ContextMenuLabel>Category</ContextMenuLabel>
          <ContextMenuRadioItem value="power">Power Tools</ContextMenuRadioItem>
          <ContextMenuRadioItem value="hand">Hand Tools</ContextMenuRadioItem>
        </ContextMenuRadioGroup>
      </ContextMenuContent>
    </ContextMenu>
  ),
};

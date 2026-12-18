import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from './menubar';

const meta = {
  title: 'UI/Menubar',
  component: Menubar,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Menubar>;

export default meta;
type Story = StoryObj<typeof meta>;

function InventoryMenus() {
  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState('name');
  return (
    <>
      <MenubarMenu value="file">
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>
            New item <MenubarShortcut>Ctrl+N</MenubarShortcut>
          </MenubarItem>
          <MenubarItem>Scan receipt</MenubarItem>
          <MenubarSub>
            <MenubarSubTrigger>Export</MenubarSubTrigger>
            <MenubarSubContent>
              <MenubarItem>CSV spreadsheet</MenubarItem>
              <MenubarItem>Insurance PDF</MenubarItem>
            </MenubarSubContent>
          </MenubarSub>
          <MenubarSeparator />
          <MenubarItem disabled>Print labels</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="view">
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarLabel>Show</MenubarLabel>
          <MenubarCheckboxItem checked={showArchived} onCheckedChange={setShowArchived}>
            Archived items
          </MenubarCheckboxItem>
          <MenubarSeparator />
          <MenubarLabel>Sort by</MenubarLabel>
          <MenubarRadioGroup value={sort} onValueChange={setSort}>
            <MenubarRadioItem value="name">Name</MenubarRadioItem>
            <MenubarRadioItem value="location">Location</MenubarRadioItem>
            <MenubarRadioItem value="value">Value</MenubarRadioItem>
          </MenubarRadioGroup>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu value="help">
        <MenubarTrigger>Help</MenubarTrigger>
        <MenubarContent>
          <MenubarItem inset>Keyboard shortcuts</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </>
  );
}

export const Default: Story = {
  render: () => (
    <Menubar>
      <InventoryMenus />
    </Menubar>
  ),
};

export const OpenFileMenu: Story = {
  render: () => (
    <Menubar value="file">
      <InventoryMenus />
    </Menubar>
  ),
};

export const OpenViewMenu: Story = {
  render: () => (
    <Menubar value="view">
      <InventoryMenus />
    </Menubar>
  ),
};

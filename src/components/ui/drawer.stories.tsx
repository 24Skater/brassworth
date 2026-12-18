import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from './drawer';

const meta = {
  title: 'UI/Drawer',
  component: Drawer,
  tags: ['autodocs'],
} satisfies Meta<typeof Drawer>;

export default meta;
type Story = StoryObj<typeof meta>;

const Body = () => (
  <DrawerContent>
    <div className="mx-auto w-full max-w-sm">
      <DrawerHeader>
        <DrawerTitle>Milwaukee M18 drill</DrawerTitle>
        <DrawerDescription>Garage - Power Tools - Warranty until 2029</DrawerDescription>
      </DrawerHeader>
      <DrawerFooter>
        <Button>Edit item</Button>
        <DrawerClose asChild>
          <Button variant="outline">Close</Button>
        </DrawerClose>
      </DrawerFooter>
    </div>
  </DrawerContent>
);

export const Default: Story = {
  render: (args) => (
    <Drawer {...args}>
      <DrawerTrigger asChild>
        <Button variant="outline">Item details</Button>
      </DrawerTrigger>
      <Body />
    </Drawer>
  ),
};

export const OpenByDefault: Story = {
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false, height: '360px' } } },
  render: (args) => (
    <Drawer {...args}>
      <DrawerTrigger asChild>
        <Button variant="outline">Item details</Button>
      </DrawerTrigger>
      <Body />
    </Drawer>
  ),
};

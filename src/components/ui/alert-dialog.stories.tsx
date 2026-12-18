import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog';

const meta = {
  title: 'UI/AlertDialog',
  component: AlertDialog,
  tags: ['autodocs'],
} satisfies Meta<typeof AlertDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const Body = () => (
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Delete Milwaukee M18 drill?</AlertDialogTitle>
      <AlertDialogDescription>
        This removes the item, its receipt and its warranty. This cannot be undone.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Keep item</AlertDialogCancel>
      <AlertDialogAction>Delete</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
);

export const Default: Story = {
  render: (args) => (
    <AlertDialog {...args}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Delete item</Button>
      </AlertDialogTrigger>
      <Body />
    </AlertDialog>
  ),
};

export const OpenByDefault: Story = {
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false, height: '320px' } } },
  render: (args) => (
    <AlertDialog {...args}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Delete item</Button>
      </AlertDialogTrigger>
      <Body />
    </AlertDialog>
  ),
};

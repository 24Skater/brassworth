import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from './toast';
import { Toaster } from './toaster';
import { toast } from './use-toast';

const meta = {
  title: 'UI/Toast',
  component: Toast,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <ToastProvider>
        <div className="min-h-48">
          <Story />
        </div>
        <ToastViewport className="static max-w-md p-0" />
      </ToastProvider>
    ),
  ],
} satisfies Meta<typeof Toast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { open: true },
  render: (args) => (
    <Toast {...args}>
      <div className="grid gap-1">
        <ToastTitle>Item saved</ToastTitle>
        <ToastDescription>Milwaukee M18 drill added to Garage.</ToastDescription>
      </div>
      <ToastClose />
    </Toast>
  ),
};

export const Destructive: Story = {
  args: { open: true, variant: 'destructive' },
  render: (args) => (
    <Toast {...args}>
      <div className="grid gap-1">
        <ToastTitle>Receipt upload failed</ToastTitle>
        <ToastDescription>The file is larger than 10 MB.</ToastDescription>
      </div>
      <ToastClose />
    </Toast>
  ),
};

export const WithAction: Story = {
  args: { open: true },
  render: (args) => (
    <Toast {...args}>
      <div className="grid gap-1">
        <ToastTitle>Item deleted</ToastTitle>
        <ToastDescription>DeWalt circular saw removed from the Shed.</ToastDescription>
      </div>
      <ToastAction altText="Undo deleting the DeWalt circular saw">Undo</ToastAction>
      <ToastClose />
    </Toast>
  ),
};

export const TitleOnly: Story = {
  args: { open: true },
  render: (args) => (
    <Toast {...args}>
      <ToastTitle>Copied serial number</ToastTitle>
      <ToastClose />
    </Toast>
  ),
};

export const FromToasterHook: Story = {
  render: () => (
    <>
      <Toaster />
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={() => toast({ title: 'Warranty added', description: 'Valid until March 2028.' })}
        >
          Default toast
        </Button>
        <Button
          variant="destructive"
          onClick={() =>
            toast({
              variant: 'destructive',
              title: 'Could not save item',
              description: 'Check your connection and try again.',
            })
          }
        >
          Destructive toast
        </Button>
      </div>
    </>
  ),
};

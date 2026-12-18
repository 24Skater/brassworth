import type { Meta, StoryObj } from '@storybook/react-vite';
import { FileText } from 'lucide-react';
import { fn } from 'storybook/test';
import { FileDropzone } from './file-dropzone';

const meta = {
  title: 'UI/FileDropzone',
  component: FileDropzone,
  tags: ['autodocs'],
  args: {
    'aria-label': 'Upload photos',
    accept: 'image/*',
    multiple: true,
    maxSizeBytes: 10 * 1024 * 1024,
    onFiles: fn(),
    onReject: fn(),
  },
  decorators: [(Story) => <div className="max-w-md">{Story()}</div>],
} satisfies Meta<typeof FileDropzone>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Photos: Story = {};

export const Receipt: Story = {
  args: {
    'aria-label': 'Upload receipt',
    accept: 'image/*,application/pdf',
    multiple: false,
    maxSizeBytes: 5 * 1024 * 1024,
    children: (
      <>
        <FileText aria-hidden="true" className="h-8 w-8" />
        <span className="font-medium text-foreground">Add a receipt</span>
        <span className="text-xs">PDF or image, up to 5 MB</span>
      </>
    ),
  },
};

export const DragOver: Story = {
  args: { className: 'border-primary bg-accent text-accent-foreground' },
  parameters: { docs: { description: { story: 'Styling shown while files are dragged over.' } } },
};

export const Disabled: Story = { args: { disabled: true } };

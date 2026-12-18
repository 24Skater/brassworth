import type { Meta, StoryObj } from '@storybook/react-vite';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from './alert';

const meta = {
  title: 'UI/Alert',
  component: Alert,
  tags: ['autodocs'],
  argTypes: { variant: { control: 'select', options: ['default', 'destructive'] } },
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Alert {...args} className="max-w-lg">
      <ShieldCheck className="h-4 w-4" />
      <AlertTitle>Warranty registered</AlertTitle>
      <AlertDescription>Your Milwaukee M18 drill is covered until March 2029.</AlertDescription>
    </Alert>
  ),
};

export const Destructive: Story = {
  args: { variant: 'destructive' },
  render: (args) => (
    <Alert {...args} className="max-w-lg">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>Warranty expired</AlertTitle>
      <AlertDescription>The Craftsman table saw warranty ended 12 days ago.</AlertDescription>
    </Alert>
  ),
};

export const WithoutIcon: Story = {
  render: (args) => (
    <Alert {...args} className="max-w-lg">
      <AlertTitle>3 items need a location</AlertTitle>
      <AlertDescription>Assign them to Garage, Shed or another place.</AlertDescription>
    </Alert>
  ),
};

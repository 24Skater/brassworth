import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar, AvatarFallback, AvatarImage } from './avatar';

const meta = {
  title: 'UI/Avatar',
  component: Avatar,
  tags: ['autodocs'],
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fallback: Story = {
  render: (args) => (
    <Avatar {...args}>
      <AvatarFallback>RM</AvatarFallback>
    </Avatar>
  ),
};

export const BrokenImageFallsBack: Story = {
  render: (args) => (
    <Avatar {...args}>
      <AvatarImage src="/does-not-exist.png" alt="Ramos" />
      <AvatarFallback>RM</AvatarFallback>
    </Avatar>
  ),
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <Avatar {...args} className="h-6 w-6">
        <AvatarFallback className="text-[10px]">JD</AvatarFallback>
      </Avatar>
      <Avatar {...args}>
        <AvatarFallback>JD</AvatarFallback>
      </Avatar>
      <Avatar {...args} className="h-16 w-16">
        <AvatarFallback className="text-lg">JD</AvatarFallback>
      </Avatar>
    </div>
  ),
};

export const HouseholdMembers: Story = {
  render: (args) => (
    <div className="flex -space-x-2">
      {['RM', 'AL', 'PK'].map((n) => (
        <Avatar key={n} {...args} className="border-2 border-background">
          <AvatarFallback>{n}</AvatarFallback>
        </Avatar>
      ))}
    </div>
  ),
};

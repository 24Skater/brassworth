import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from './label';
import { Switch } from './switch';

const meta = {
  title: 'UI/Switch',
  component: Switch,
  tags: ['autodocs'],
  args: { 'aria-label': 'Toggle setting' },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Checked: Story = { args: { defaultChecked: true } };

export const Disabled: Story = {
  render: (args) => (
    <div className="flex gap-4">
      <Switch {...args} disabled aria-label="Disabled off" />
      <Switch {...args} disabled defaultChecked aria-label="Disabled on" />
    </div>
  ),
};

export const NotificationSettings: Story = {
  render: () => (
    <div className="grid max-w-sm gap-4">
      {[
        { id: 'warranty', label: 'Warranty expiry reminders', on: true },
        { id: 'lowstock', label: 'Low stock alerts (church supplies)', on: true },
        { id: 'price', label: 'Wishlist price drops', on: false },
      ].map(({ id, label, on }) => (
        <div key={id} className="flex items-center justify-between gap-4">
          <Label htmlFor={id}>{label}</Label>
          <Switch id={id} defaultChecked={on} />
        </div>
      ))}
    </div>
  ),
};

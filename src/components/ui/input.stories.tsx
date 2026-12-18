import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './input';
import { Label } from './label';

const meta = {
  title: 'UI/Input',
  component: Input,
  tags: ['autodocs'],
  args: { 'aria-label': 'Item name', placeholder: 'Milwaukee M18 drill' },
  argTypes: {
    type: { control: 'select', options: ['text', 'email', 'password', 'number', 'date', 'file'] },
  },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Types: Story = {
  render: () => (
    <div className="grid max-w-sm gap-4">
      {[
        { id: 'name', label: 'Item name', type: 'text', placeholder: 'DeWalt circular saw' },
        { id: 'price', label: 'Purchase price (USD)', type: 'number', placeholder: '199.00' },
        { id: 'bought', label: 'Purchase date', type: 'date', placeholder: '' },
        { id: 'email', label: 'Notification email', type: 'email', placeholder: 'you@example.com' },
        { id: 'pass', label: 'Password', type: 'password', placeholder: '' },
      ].map(({ id, label, ...rest }) => (
        <div key={id} className="grid gap-2">
          <Label htmlFor={id}>{label}</Label>
          <Input id={id} {...rest} />
        </div>
      ))}
    </div>
  ),
};

export const File: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="receipt">Receipt photo</Label>
      <Input id="receipt" type="file" accept="image/*" />
    </div>
  ),
};

export const Disabled: Story = {
  args: { disabled: true, value: 'Serial number locked' },
};

export const WithValue: Story = {
  args: { defaultValue: 'Craftsman 5-drawer tool chest' },
};

export const Invalid: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="qty">Quantity</Label>
      <Input
        id="qty"
        type="number"
        defaultValue={-2}
        min={1}
        aria-invalid="true"
        aria-describedby="qty-err"
      />
      <p id="qty-err" className="text-sm text-destructive">
        Quantity must be at least 1.
      </p>
    </div>
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { DatePicker } from './date-picker';

const meta = {
  title: 'UI/DatePicker',
  component: DatePicker,
  tags: ['autodocs'],
  args: { 'aria-label': 'Purchase date', placeholder: 'Purchase date', onChange: fn() },
  decorators: [(Story) => <div className="w-64">{Story()}</div>],
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <DatePicker
        {...args}
        value={value}
        onChange={(d) => {
          setValue(d);
          args.onChange(d);
        }}
      />
    );
  },
} satisfies Meta<typeof DatePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = { args: { value: new Date(2025, 10, 28) } };

export const NoFutureDates: Story = {
  name: 'No future dates (purchase date)',
  args: { disabledDates: { after: new Date() } },
};

export const ShortFormat: Story = {
  args: { value: new Date(2025, 10, 28), dateFormat: 'dd/MM/yyyy' },
};

export const Disabled: Story = { args: { value: new Date(2025, 10, 28), disabled: true } };

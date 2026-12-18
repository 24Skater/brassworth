import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { Combobox } from './combobox';

const categories = [
  { value: 'electronics', label: 'Electronics' },
  { value: 'tools', label: 'Tools' },
  { value: 'furniture', label: 'Furniture' },
  { value: 'av', label: 'Audio / visual' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'office', label: 'Office supplies' },
];

const meta = {
  title: 'UI/Combobox',
  component: Combobox,
  tags: ['autodocs'],
  args: {
    options: categories,
    placeholder: 'Choose a category',
    searchPlaceholder: 'Search categories…',
    emptyText: 'No category found.',
    'aria-label': 'Category',
    onValueChange: fn(),
  },
  decorators: [(Story) => <div className="w-64">{Story()}</div>],
  render: function Render(args) {
    const [value, setValue] = useState(args.value ?? '');
    return (
      <Combobox
        {...args}
        value={value}
        onValueChange={(v) => {
          setValue(v);
          args.onValueChange(v);
        }}
      />
    );
  },
} satisfies Meta<typeof Combobox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = { args: { value: 'av' } };

export const Empty: Story = { args: { options: [] } };

export const Disabled: Story = { args: { value: 'tools', disabled: true } };

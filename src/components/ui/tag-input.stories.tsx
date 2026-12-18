import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { TagInput } from './tag-input';

const meta = {
  title: 'UI/TagInput',
  component: TagInput,
  tags: ['autodocs'],
  args: { value: [], 'aria-label': 'Tags', onChange: fn() },
  decorators: [(Story) => <div className="max-w-md">{Story()}</div>],
  render: function Render(args) {
    const [tags, setTags] = useState(args.value);
    return (
      <TagInput
        {...args}
        value={tags}
        onChange={(next) => {
          setTags(next);
          args.onChange(next);
        }}
      />
    );
  },
} satisfies Meta<typeof TagInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithTags: Story = { args: { value: ['power tools', 'garage', 'insured'] } };

export const WithSuggestions: Story = {
  args: {
    value: ['sanctuary'],
    suggestions: ['sanctuary', 'fellowship hall', 'youth room', 'audio', 'loaned out'],
  },
};

export const MaxTags: Story = { args: { value: ['kitchen', 'appliance', 'warranty'], maxTags: 3 } };

export const Disabled: Story = { args: { value: ['archived'], disabled: true } };

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from './label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from './select';

const meta = {
  title: 'UI/Select',
  component: Select,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

const Options = () => (
  <SelectContent>
    <SelectGroup>
      <SelectLabel>Home</SelectLabel>
      <SelectItem value="garage">Garage</SelectItem>
      <SelectItem value="shed">Shed</SelectItem>
      <SelectItem value="basement">Basement</SelectItem>
    </SelectGroup>
    <SelectSeparator />
    <SelectGroup>
      <SelectLabel>Church</SelectLabel>
      <SelectItem value="office">Church Office</SelectItem>
      <SelectItem value="sanctuary">Sanctuary closet</SelectItem>
      <SelectItem value="archived" disabled>
        Old parsonage (archived)
      </SelectItem>
    </SelectGroup>
  </SelectContent>
);

export const Default: Story = {
  render: (args) => (
    <div className="grid w-64 gap-2">
      <Label htmlFor="location">Location</Label>
      <Select {...args}>
        <SelectTrigger id="location">
          <SelectValue placeholder="Choose a location" />
        </SelectTrigger>
        <Options />
      </Select>
    </div>
  ),
};

export const WithValue: Story = {
  args: { defaultValue: 'shed' },
  render: Default.render,
};

export const OpenByDefault: Story = {
  args: { defaultOpen: true, defaultValue: 'garage' },
  render: Default.render,
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: 'garage' },
  render: Default.render,
};

export const CategoryPicker: Story = {
  render: (args) => (
    <div className="grid w-64 gap-2">
      <Label htmlFor="category">Category</Label>
      <Select {...args} defaultValue="power-tools">
        <SelectTrigger id="category">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {['Power Tools', 'Hand Tools', 'Lawn & Garden', 'Electronics', 'AV Equipment'].map(
            (c) => (
              <SelectItem key={c} value={c.toLowerCase().replace(/[^a-z]+/g, '-')}>
                {c}
              </SelectItem>
            )
          )}
        </SelectContent>
      </Select>
    </div>
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Label } from './label';
import { RadioGroup, RadioGroupItem } from './radio-group';

const meta = {
  title: 'UI/RadioGroup',
  component: RadioGroup,
  tags: ['autodocs'],
  args: { defaultValue: 'good', 'aria-label': 'Item condition' },
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

const conditions = [
  { value: 'new', label: 'New' },
  { value: 'good', label: 'Good' },
  { value: 'worn', label: 'Worn' },
  { value: 'broken', label: 'Needs repair' },
];

export const Default: Story = {
  render: (args) => (
    <RadioGroup {...args}>
      {conditions.map(({ value, label }) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`cond-${value}`} />
          <Label htmlFor={`cond-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

export const Horizontal: Story = {
  render: (args) => (
    <RadioGroup {...args} className="flex gap-6">
      {conditions.map(({ value, label }) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`h-cond-${value}`} />
          <Label htmlFor={`h-cond-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

export const Disabled: Story = {
  args: { disabled: true },
  render: (args) => (
    <RadioGroup {...args}>
      {conditions.map(({ value, label }) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`d-cond-${value}`} />
          <Label htmlFor={`d-cond-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

export const OneOptionDisabled: Story = {
  render: (args) => (
    <RadioGroup {...args} defaultValue="church">
      {[
        { value: 'home', label: 'Home inventory' },
        { value: 'church', label: 'Church inventory' },
        { value: 'business', label: 'Small business (upgrade required)', disabled: true },
      ].map(({ value, label, disabled }) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`ws-${value}`} disabled={disabled} />
          <Label htmlFor={`ws-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

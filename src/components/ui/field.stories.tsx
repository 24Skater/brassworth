import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field, FieldControl, FieldDescription, FieldError, FieldLabel } from './field';
import { Input } from './input';
import { Textarea } from './textarea';

const meta = {
  title: 'UI/Field',
  component: Field,
  tags: ['autodocs'],
  decorators: [(Story) => <div className="max-w-sm">{Story()}</div>],
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Field>
      <FieldLabel>Item name</FieldLabel>
      <FieldControl>
        <Input placeholder="Cordless drill" />
      </FieldControl>
    </Field>
  ),
};

export const WithDescription: Story = {
  render: () => (
    <Field>
      <FieldLabel>Serial number</FieldLabel>
      <FieldControl>
        <Input placeholder="DCD771C2-0042" />
      </FieldControl>
      <FieldDescription>Printed on the rating plate. Used for insurance claims.</FieldDescription>
    </Field>
  ),
};

export const WithError: Story = {
  render: () => (
    <Field>
      <FieldLabel>Purchase price</FieldLabel>
      <FieldControl>
        <Input defaultValue="-40" inputMode="decimal" />
      </FieldControl>
      <FieldDescription>What you paid, before tax.</FieldDescription>
      <FieldError>Price cannot be negative.</FieldError>
    </Field>
  ),
};

export const Textarea_: Story = {
  name: 'Textarea',
  render: () => (
    <Field>
      <FieldLabel>Notes</FieldLabel>
      <FieldControl>
        <Textarea placeholder="Lent to the youth group for the spring retreat." />
      </FieldControl>
    </Field>
  ),
};

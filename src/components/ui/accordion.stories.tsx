import type { Meta, StoryObj } from '@storybook/react-vite';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './accordion';

const meta = {
  title: 'UI/Accordion',
  component: Accordion,
  tags: ['autodocs'],
} satisfies Meta<typeof Accordion>;

export default meta;
type Story = StoryObj<typeof meta>;

const faq = (
  <>
    <AccordionItem value="warranty">
      <AccordionTrigger>How do I track a warranty?</AccordionTrigger>
      <AccordionContent>
        Open an item, add its purchase date and warranty length, and Brassworth will remind you
        before it expires.
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="receipt">
      <AccordionTrigger>Can I attach a receipt?</AccordionTrigger>
      <AccordionContent>Yes. Upload a photo or PDF on the item's Receipts tab.</AccordionContent>
    </AccordionItem>
    <AccordionItem value="location">
      <AccordionTrigger>What are locations?</AccordionTrigger>
      <AccordionContent>
        Places like Garage or Shed where an item lives, so you can find your Milwaukee M18 drill
        fast.
      </AccordionContent>
    </AccordionItem>
  </>
);

export const Single: Story = {
  args: { type: 'single', collapsible: true, defaultValue: 'warranty' },
  render: (args) => (
    <Accordion {...args} className="w-full max-w-md">
      {faq}
    </Accordion>
  ),
};

export const Multiple: Story = {
  args: { type: 'multiple', defaultValue: ['warranty', 'receipt'] },
  render: (args) => (
    <Accordion {...args} className="w-full max-w-md">
      {faq}
    </Accordion>
  ),
};

export const DisabledItem: Story = {
  args: { type: 'single', collapsible: true },
  render: (args) => (
    <Accordion {...args} className="w-full max-w-md">
      <AccordionItem value="a">
        <AccordionTrigger>Garage</AccordionTrigger>
        <AccordionContent>14 items, including the M18 drill and torque wrench.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="b" disabled>
        <AccordionTrigger>Shed (archived)</AccordionTrigger>
        <AccordionContent>Archived.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
};

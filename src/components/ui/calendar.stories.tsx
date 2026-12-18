import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { Calendar } from './calendar';

const meta = {
  title: 'UI/Calendar',
  component: Calendar,
  tags: ['autodocs'],
} satisfies Meta<typeof Calendar>;

export default meta;
type Story = StoryObj<typeof meta>;

const month = new Date(2026, 5, 1);

export const Default: Story = { args: { defaultMonth: month } };

export const SingleSelection: Story = {
  render: function Render() {
    const [date, setDate] = useState<Date | undefined>(new Date(2026, 5, 14));
    return (
      <Calendar
        mode="single"
        defaultMonth={month}
        selected={date}
        onSelect={setDate}
        className="rounded-md border w-fit"
      />
    );
  },
};

export const RangeSelection: Story = {
  render: function Render() {
    const [range, setRange] = useState<DateRange | undefined>({
      from: new Date(2026, 5, 10),
      to: new Date(2026, 5, 16),
    });
    return (
      <Calendar
        mode="range"
        defaultMonth={month}
        selected={range}
        onSelect={setRange}
        className="rounded-md border w-fit"
      />
    );
  },
};

export const WarrantyExpiryDisabledPast: Story = {
  render: () => (
    <Calendar
      mode="single"
      defaultMonth={month}
      disabled={{ before: new Date(2026, 5, 10) }}
      className="rounded-md border w-fit"
    />
  ),
};

export const HideOutsideDays: Story = { args: { defaultMonth: month, showOutsideDays: false } };

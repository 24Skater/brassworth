import type { Meta, StoryObj } from '@storybook/react-vite';
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from './chart';

const meta = {
  title: 'UI/Chart',
  component: ChartContainer,
  tags: ['autodocs'],
} satisfies Meta<typeof ChartContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

const byCategory = [
  { category: 'Power Tools', value: 4200 },
  { category: 'Hand Tools', value: 1850 },
  { category: 'Furniture', value: 3100 },
  { category: 'AV Gear', value: 2600 },
  { category: 'Kitchen', value: 730 },
];

const valueConfig = {
  value: { label: 'Value (USD)', color: 'hsl(var(--primary))' },
} satisfies ChartConfig;

export const ValueByCategory: Story = {
  args: { config: valueConfig, children: <div /> },
  render: () => (
    <ChartContainer config={valueConfig} className="min-h-[240px] w-full max-w-xl">
      <BarChart accessibilityLayer data={byCategory}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="category" tickLine={false} axisLine={false} />
        <YAxis tickFormatter={(v: number) => `$${v / 1000}k`} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
};

const trend = [
  { month: 'Jan', owned: 9800, wishlist: 1200 },
  { month: 'Feb', owned: 10400, wishlist: 1500 },
  { month: 'Mar', owned: 11100, wishlist: 900 },
  { month: 'Apr', owned: 11800, wishlist: 1700 },
  { month: 'May', owned: 12480, wishlist: 1300 },
];

const trendConfig = {
  owned: { label: 'Owned', color: 'hsl(var(--primary))' },
  wishlist: { label: 'Wishlist', color: 'hsl(var(--muted-foreground))' },
} satisfies ChartConfig;

export const OwnedVsWishlistWithLegend: Story = {
  args: { config: trendConfig, children: <div /> },
  render: () => (
    <ChartContainer config={trendConfig} className="min-h-[260px] w-full max-w-xl">
      <LineChart accessibilityLayer data={trend}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line dataKey="owned" stroke="var(--color-owned)" strokeWidth={2} dot={false} />
        <Line dataKey="wishlist" stroke="var(--color-wishlist)" strokeWidth={2} dot={false} />
      </LineChart>
    </ChartContainer>
  ),
};

const themedConfig = {
  value: {
    label: 'Value (USD)',
    theme: { light: 'hsl(var(--primary))', dark: 'hsl(var(--accent-foreground))' },
  },
} satisfies ChartConfig;

export const ThemedSeriesColor: Story = {
  args: { config: themedConfig, children: <div /> },
  render: () => (
    <ChartContainer config={themedConfig} className="min-h-[200px] w-full max-w-md">
      <BarChart data={byCategory.slice(0, 3)} layout="vertical">
        <XAxis type="number" hide />
        <YAxis dataKey="category" type="category" tickLine={false} axisLine={false} width={90} />
        <ChartTooltip content={<ChartTooltipContent hideLabel />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
};

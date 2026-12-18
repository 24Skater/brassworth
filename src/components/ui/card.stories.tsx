import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';
import { Button } from './button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card';

const meta = {
  title: 'UI/Card',
  component: Card,
  tags: ['autodocs'],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Card {...args} className="w-80">
      <CardHeader>
        <CardTitle>Milwaukee M18 drill</CardTitle>
        <CardDescription>Garage - Power Tools</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm">Purchased 2024-03-14 for $179.00.</p>
      </CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">View</Button>
        <Button size="sm" variant="outline">
          Edit
        </Button>
      </CardFooter>
    </Card>
  ),
};

export const ContentOnly: Story = {
  render: (args) => (
    <Card {...args} className="w-80">
      <CardContent className="pt-6">
        <p className="text-sm">Total inventory value</p>
        <p className="text-3xl font-semibold">$12,480</p>
      </CardContent>
    </Card>
  ),
};

export const WithBadges: Story = {
  render: (args) => (
    <Card {...args} className="w-80">
      <CardHeader>
        <CardTitle className="text-lg">Folding tables x4</CardTitle>
        <CardDescription>Church fellowship hall</CardDescription>
      </CardHeader>
      <CardContent className="flex gap-2">
        <Badge variant="secondary">Shed</Badge>
        <Badge variant="outline">Furniture</Badge>
      </CardContent>
    </Card>
  ),
};

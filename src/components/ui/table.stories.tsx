import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './table';

const meta = {
  title: 'UI/Table',
  component: Table,
  tags: ['autodocs'],
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

const inventory = [
  { name: 'Milwaukee M18 Fuel drill', category: 'Power Tools', location: 'Garage', value: 199 },
  { name: 'Honda HRX217 lawn mower', category: 'Lawn & Garden', location: 'Shed', value: 549 },
  { name: 'Craftsman 5-drawer tool chest', category: 'Hand Tools', location: 'Garage', value: 320 },
  { name: 'Epson projector', category: 'AV Equipment', location: 'Church Office', value: 780 },
  { name: 'Werner 6 ft ladder', category: 'Hand Tools', location: 'Shed', value: 89 },
];

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const total = inventory.reduce((sum, i) => sum + i.value, 0);

export const InventoryTable: Story = {
  render: (args) => (
    <Table {...args}>
      <TableCaption>Items across Garage, Shed, and Church Office.</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead>Category</TableHead>
          <TableHead>Location</TableHead>
          <TableHead className="text-right">Value</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {inventory.map((i) => (
          <TableRow key={i.name}>
            <TableCell className="font-medium">{i.name}</TableCell>
            <TableCell>
              <Badge variant="secondary">{i.category}</Badge>
            </TableCell>
            <TableCell>{i.location}</TableCell>
            <TableCell className="text-right">{money(i.value)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={3}>Total estimated value</TableCell>
          <TableCell className="text-right">{money(total)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  ),
};

export const SelectedRow: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead>Warranty</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow data-state="selected">
          <TableCell className="font-medium">Milwaukee M18 Fuel drill</TableCell>
          <TableCell>Until Mar 2028</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-medium">Epson projector</TableCell>
          <TableCell>Expired</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

export const Empty: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead>Location</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell colSpan={2} className="h-24 text-center text-muted-foreground">
            No items in the Shed yet.
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

const meta = {
  title: 'UI/Tabs',
  component: Tabs,
  tags: ['autodocs'],
  args: { defaultValue: 'details' },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Tabs {...args} className="max-w-md">
      <TabsList>
        <TabsTrigger value="details">Details</TabsTrigger>
        <TabsTrigger value="receipts">Receipts</TabsTrigger>
        <TabsTrigger value="warranty">Warranty</TabsTrigger>
      </TabsList>
      <TabsContent value="details">
        <p className="text-sm">Milwaukee M18 Fuel drill. Power Tools, stored in the Garage.</p>
      </TabsContent>
      <TabsContent value="receipts">
        <p className="text-sm">Home Depot receipt, March 14 2023, $199.00.</p>
      </TabsContent>
      <TabsContent value="warranty">
        <p className="text-sm">5-year limited warranty, valid until March 2028.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const DisabledTab: Story = {
  args: { defaultValue: 'owned' },
  render: (args) => (
    <Tabs {...args} className="max-w-md">
      <TabsList>
        <TabsTrigger value="owned">Owned</TabsTrigger>
        <TabsTrigger value="wishlist">Wishlist</TabsTrigger>
        <TabsTrigger value="sold" disabled>
          Sold
        </TabsTrigger>
      </TabsList>
      <TabsContent value="owned">
        <p className="text-sm">312 items owned.</p>
      </TabsContent>
      <TabsContent value="wishlist">
        <p className="text-sm">7 items on your wishlist.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const LocationTabs: Story = {
  args: { defaultValue: 'garage' },
  render: (args) => (
    <Tabs {...args} className="max-w-lg">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="garage">Garage</TabsTrigger>
        <TabsTrigger value="shed">Shed</TabsTrigger>
        <TabsTrigger value="church">Church Office</TabsTrigger>
      </TabsList>
      <TabsContent value="garage">
        <p className="text-sm">38 items, $9,420.</p>
      </TabsContent>
      <TabsContent value="shed">
        <p className="text-sm">14 items, $1,860.</p>
      </TabsContent>
      <TabsContent value="church">
        <p className="text-sm">52 items, $6,310.</p>
      </TabsContent>
    </Tabs>
  ),
};

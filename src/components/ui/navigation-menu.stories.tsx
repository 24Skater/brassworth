import type { Meta, StoryObj } from '@storybook/react-vite';
import { Link } from 'react-router-dom';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from './navigation-menu';

const meta = {
  title: 'UI/NavigationMenu',
  component: NavigationMenu,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="min-h-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NavigationMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

const places = [
  { name: 'Garage', note: 'Power tools, hand tools, automotive' },
  { name: 'Shed', note: 'Lawn and garden, ladders' },
  { name: 'Church Office', note: 'Projectors, folding tables, AV gear' },
];

function Links({ label, defaultValue }: { label: string; defaultValue?: string }) {
  return (
    <NavigationMenu aria-label={label} defaultValue={defaultValue}>
      <NavigationMenuList>
        <NavigationMenuItem value="locations">
          <NavigationMenuTrigger>Locations</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid w-80 gap-1 p-3">
              {places.map((p) => (
                <li key={p.name}>
                  <NavigationMenuLink asChild>
                    <Link
                      to="/locations"
                      className="block rounded-md p-2 hover:bg-accent focus:bg-accent"
                    >
                      <span className="text-sm font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.note}</span>
                    </Link>
                  </NavigationMenuLink>
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem value="categories">
          <NavigationMenuTrigger>Categories</NavigationMenuTrigger>
          <NavigationMenuContent>
            <ul className="grid w-60 gap-1 p-3 text-sm">
              <li>Power Tools</li>
              <li>Lawn &amp; Garden</li>
              <li>Electronics</li>
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
            <Link to="/wishlist">Wishlist</Link>
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}

export const Default: Story = { render: () => <Links label="Inventory" /> };

export const OpenByDefault: Story = {
  render: () => <Links label="Inventory (open)" defaultValue="locations" />,
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  FolderTree,
  Heart,
  LayoutDashboard,
  MapPin,
  Package,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Separator } from './separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from './sidebar';

const meta = {
  title: 'UI/Sidebar',
  component: Sidebar,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, height: '520px' } } },
} satisfies Meta<typeof Sidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

type Entry = { title: string; icon: LucideIcon; badge?: string };

const browse: Entry[] = [
  { title: 'Dashboard', icon: LayoutDashboard },
  { title: 'Items', icon: Package, badge: '312' },
  { title: 'Locations', icon: MapPin },
  { title: 'Categories', icon: FolderTree },
  { title: 'Wishlist', icon: Heart, badge: '7' },
];

function AppSidebar({
  collapsible = 'offcanvas',
  variant = 'sidebar',
}: {
  collapsible?: 'offcanvas' | 'icon' | 'none';
  variant?: 'sidebar' | 'floating' | 'inset';
}) {
  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5 font-semibold">
          <Package className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Brassworth</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Inventory</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {browse.map(({ title, icon: Icon, badge }) => (
                <SidebarMenuItem key={title}>
                  <SidebarMenuButton isActive={title === 'Items'} tooltip={title}>
                    <Icon />
                    <span>{title}</span>
                  </SidebarMenuButton>
                  {badge && <SidebarMenuBadge>{badge}</SidebarMenuBadge>}
                  {title === 'Locations' && (
                    <SidebarMenuSub>
                      {['Garage', 'Shed', 'Church Office'].map((place) => (
                        <SidebarMenuSubItem key={place}>
                          <SidebarMenuSubButton href="#">
                            <span>{place}</span>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Settings">
              <Settings />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function PageContent() {
  return (
    <SidebarInset>
      <header className="flex h-14 items-center gap-2 border-b px-4">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4" />
        <h1 className="text-sm font-medium">Items</h1>
      </header>
      <div className="grid gap-4 p-4 sm:grid-cols-3">
        {[
          ['Total items', '312'],
          ['Estimated value', '$48,310'],
          ['Warranties expiring', '4'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
    </SidebarInset>
  );
}

export const FullLayout: Story = {
  render: () => (
    <SidebarProvider>
      <AppSidebar />
      <PageContent />
    </SidebarProvider>
  ),
};

export const CollapsedToIcons: Story = {
  render: () => (
    <SidebarProvider defaultOpen={false}>
      <AppSidebar collapsible="icon" />
      <PageContent />
    </SidebarProvider>
  ),
};

export const CollapsibleToIconsExpanded: Story = {
  render: () => (
    <SidebarProvider>
      <AppSidebar collapsible="icon" />
      <PageContent />
    </SidebarProvider>
  ),
};

export const FloatingVariant: Story = {
  render: () => (
    <SidebarProvider>
      <AppSidebar variant="floating" />
      <PageContent />
    </SidebarProvider>
  ),
};

export const LoadingMenu: Story = {
  render: () => (
    <SidebarProvider>
      <Sidebar>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Inventory</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {[0, 1, 2, 3, 4].map((i) => (
                  <SidebarMenuItem key={i}>
                    <SidebarMenuSkeleton showIcon />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <PageContent />
    </SidebarProvider>
  ),
};

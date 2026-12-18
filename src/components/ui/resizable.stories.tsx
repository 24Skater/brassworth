import type { Meta, StoryObj } from '@storybook/react-vite';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './resizable';

const meta = {
  title: 'UI/Resizable',
  component: ResizablePanelGroup,
  tags: ['autodocs'],
  args: { direction: 'horizontal' },
} satisfies Meta<typeof ResizablePanelGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

const Pane = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="h-full p-4">
    <h3 className="text-sm font-semibold">{title}</h3>
    <div className="mt-2 text-sm text-muted-foreground">{children}</div>
  </div>
);

export const Horizontal: Story = {
  render: (args) => (
    <ResizablePanelGroup {...args} className="h-64 max-w-2xl rounded-lg border">
      <ResizablePanel defaultSize={35} minSize={20}>
        <Pane title="Locations">Garage, Shed, Church Office</Pane>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={65}>
        <Pane title="Garage">38 items, estimated value $9,420</Pane>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
};

export const Vertical: Story = {
  args: { direction: 'vertical' },
  render: (args) => (
    <ResizablePanelGroup {...args} className="h-80 max-w-md rounded-lg border">
      <ResizablePanel defaultSize={40}>
        <Pane title="Milwaukee M18 drill">Power Tools / Garage</Pane>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={60}>
        <Pane title="Receipt">Home Depot, March 14 2023, $199.00</Pane>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
};

export const ThreePanelsWithoutGrip: Story = {
  render: (args) => (
    <ResizablePanelGroup {...args} className="h-64 max-w-3xl rounded-lg border">
      <ResizablePanel defaultSize={25} minSize={15}>
        <Pane title="Categories">Power Tools</Pane>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={50}>
        <Pane title="Items">M18 drill, circular saw, impact driver</Pane>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={25} minSize={15}>
        <Pane title="Details">Select an item</Pane>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
};

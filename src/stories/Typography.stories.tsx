import type { Meta, StoryObj } from '@storybook/react-vite';

/** Each style uses the Tailwind classes the app's pages already use. */
const meta = {
  title: 'Foundations/Typography',
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Headings: Story = {
  render: () => (
    <div className="space-y-4">
      <h1 className="text-4xl font-bold text-foreground">Heading 1: Catalogue everything</h1>
      <h2 className="text-3xl font-bold text-foreground">Heading 2: Settings</h2>
      <h3 className="text-2xl font-semibold">Heading 3: Milwaukee M18 Drill</h3>
      <h4 className="text-xl font-semibold text-foreground">Heading 4: Built for claims</h4>
    </div>
  ),
};

export const Body: Story = {
  render: () => (
    <div className="max-w-prose space-y-4">
      <p className="text-xl text-muted-foreground">
        Lead: know what you own, where it is, and what it is worth.
      </p>
      <p>
        Body: Brassworth tracks the tools, instruments and equipment in your home, church or small
        business, with purchase details, location and a full history of loans and repairs.
      </p>
      <p className="text-muted-foreground">
        Muted: Estimated current value of everything you still hold.
      </p>
      <p className="text-sm text-muted-foreground">Small: Joined 12 March 2024</p>
      <p className="text-sm">
        Code: <code className="rounded bg-muted px-1 py-0.5 font-mono">docs/AUTH_PROVIDERS.md</code>
      </p>
      <blockquote className="border-l-4 border-primary pl-4 italic text-muted-foreground">
        A place for everything, and everything in its place.
      </blockquote>
    </div>
  ),
};

export const Lists: Story = {
  render: () => (
    <div className="grid max-w-prose gap-6 sm:grid-cols-2">
      <div>
        <h3 className="mb-2 text-lg font-semibold">Unordered</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Power tools</li>
          <li>IT equipment</li>
          <li>Sound and lighting</li>
        </ul>
      </div>
      <div>
        <h3 className="mb-2 text-lg font-semibold">Ordered</h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Add the item</li>
          <li>Pick a location</li>
          <li>Print a label</li>
        </ol>
      </div>
      <div className="sm:col-span-2">
        <h3 className="mb-2 text-lg font-semibold">Key figures</h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-foreground">Paid</dt>
            <dd className="text-lg font-semibold tabular-nums">189.00</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Worth now</dt>
            <dd className="text-lg font-semibold tabular-nums">150.00</dd>
            <dd className="text-xs text-muted-foreground">Straight line</dd>
          </div>
        </dl>
      </div>
    </div>
  ),
};

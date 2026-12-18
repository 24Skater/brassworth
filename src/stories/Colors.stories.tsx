import { useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';

/** A fill token and the token its text uses, when it has one. */
interface TokenPair {
  fill: string;
  text?: string;
}

const SURFACES: TokenPair[] = [
  { fill: 'background', text: 'foreground' },
  { fill: 'card', text: 'card-foreground' },
  { fill: 'popover', text: 'popover-foreground' },
  { fill: 'muted', text: 'muted-foreground' },
  { fill: 'secondary', text: 'secondary-foreground' },
];

const ACTIONS: TokenPair[] = [
  { fill: 'primary', text: 'primary-foreground' },
  { fill: 'accent', text: 'accent-foreground' },
  { fill: 'destructive', text: 'destructive-foreground' },
];

const LINES: TokenPair[] = [{ fill: 'border' }, { fill: 'input' }, { fill: 'ring' }];

const SIDEBAR: TokenPair[] = [
  { fill: 'sidebar-background', text: 'sidebar-foreground' },
  { fill: 'sidebar-primary', text: 'sidebar-primary-foreground' },
  { fill: 'sidebar-accent', text: 'sidebar-accent-foreground' },
  { fill: 'sidebar-border' },
  { fill: 'sidebar-ring' },
];

/**
 * Re-renders when the toolbar palette (a <style> in <head>) or the light/dark
 * class on <html> changes, so the swatches never show stale values.
 */
function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    observer.observe(document.head, { childList: true });
    return () => observer.disconnect();
  }, []);
  return version;
}

const readVar = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

function Swatch({ fill, text }: TokenPair) {
  const value = readVar(fill);
  return (
    <li className="overflow-hidden rounded-md border border-border bg-card text-card-foreground">
      <div
        className="flex h-20 items-end justify-between px-3 py-2 text-sm font-semibold"
        style={{
          backgroundColor: `hsl(${value})`,
          color: text ? `hsl(${readVar(text)})` : undefined,
        }}
      >
        <span>{text ? 'Aa' : ''}</span>
        {text && <span className="text-xs font-normal">on {fill}</span>}
      </div>
      <div className="space-y-0.5 px-3 py-2">
        <code className="block text-xs font-semibold">--{fill}</code>
        {text && <code className="block text-xs text-muted-foreground">--{text}</code>}
        <code className="block text-xs tabular-nums text-muted-foreground">{value}</code>
      </div>
    </li>
  );
}

function Group({ title, pairs }: { title: string; pairs: TokenPair[] }) {
  return (
    <section aria-labelledby={`group-${title}`} className="space-y-3">
      <h3 id={`group-${title}`} className="text-lg font-semibold">
        {title}
      </h3>
      <ul className="grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3 lg:grid-cols-4">
        {pairs.map((pair) => (
          <Swatch key={pair.fill} {...pair} />
        ))}
      </ul>
    </section>
  );
}

function AllTokensView() {
  useThemeVersion();
  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        Values are read live with getComputedStyle, so the Palette and theme toolbar change them.
      </p>
      <Group title="Surfaces" pairs={SURFACES} />
      <Group title="Actions" pairs={ACTIONS} />
      <Group title="Lines and focus" pairs={LINES} />
      <Group title="Sidebar" pairs={SIDEBAR} />
    </div>
  );
}

/** Which of the three palette inputs each token comes from (see deriveVariables). */
const ROLES: Array<{ role: string; blurb: string; pairs: TokenPair[] }> = [
  {
    role: 'Primary',
    blurb: 'The brand colour. Text is chosen for contrast on the fill and on the page ground.',
    pairs: [
      { fill: 'primary', text: 'primary-foreground' },
      { fill: 'sidebar-primary', text: 'sidebar-primary-foreground' },
      { fill: 'ring' },
      { fill: 'sidebar-ring' },
    ],
  },
  {
    role: 'Accent',
    blurb: 'A tinted highlight for hover and selected states, with readable text.',
    pairs: [{ fill: 'accent', text: 'accent-foreground' }],
  },
  {
    role: 'Neutral',
    blurb: 'Tints of the neutral drive every surface, border and text colour, and the sidebar.',
    pairs: [
      ...SURFACES,
      { fill: 'border' },
      { fill: 'input' },
      { fill: 'sidebar-background', text: 'sidebar-foreground' },
      { fill: 'sidebar-accent', text: 'sidebar-accent-foreground' },
      { fill: 'sidebar-border' },
    ],
  },
  {
    role: 'Fixed (not derived)',
    blurb: 'Destructive stays the same under every palette so delete never looks like primary.',
    pairs: [{ fill: 'destructive', text: 'destructive-foreground' }],
  },
];

function PaletteRolesView() {
  useThemeVersion();
  return (
    <div className="space-y-8">
      {ROLES.map(({ role, blurb, pairs }) => (
        <div key={role} className="space-y-1">
          <p className="text-sm text-muted-foreground">{blurb}</p>
          <Group title={role} pairs={pairs} />
        </div>
      ))}
    </div>
  );
}

const meta = {
  title: 'Foundations/Colors',
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllTokens: Story = {
  render: () => <AllTokensView />,
};

export const PaletteRoles: Story = {
  name: 'Palette roles',
  render: () => <PaletteRolesView />,
};

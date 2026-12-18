import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatTile } from '@/components/ui/stat-tile';

describe('StatTile', () => {
  it('shows label, value and description', () => {
    render(<StatTile label="Total items" value="1,284" description="across 12 locations" />);
    expect(screen.getByText('Total items')).toBeInTheDocument();
    expect(screen.getByText('1,284')).toBeInTheDocument();
    expect(screen.getByText('across 12 locations')).toBeInTheDocument();
  });

  it.each([
    ['up', '+12%', 'Up +12%'],
    ['down', '-3%', 'Down -3%'],
    ['flat', '0%', 'No change 0%'],
  ] as const)('reads the %s trend as text', (trend, value, text) => {
    const { container } = render(
      <StatTile label="Insured value" value="$48,200" delta={{ value, trend }} />
    );
    expect(container).toHaveTextContent(text);
  });

  it('shows skeletons instead of the value while loading', () => {
    const { container } = render(<StatTile label="Total items" value="1,284" loading />);
    expect(screen.queryByText('1,284')).not.toBeInTheDocument();
    expect(screen.getByText('Loading Total items')).toBeInTheDocument();
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
  });
});

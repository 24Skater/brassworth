import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Combobox } from '@/components/ui/combobox';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const locations = [
  { value: 'garage', label: 'Garage' },
  { value: 'fellowship-hall', label: 'Fellowship Hall' },
  { value: 'storeroom', label: 'Back storeroom' },
];

function Harness({ onValueChange }: { onValueChange: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <Combobox
      aria-label="Location"
      options={locations}
      value={value}
      placeholder="Choose a location"
      emptyText="No location found."
      onValueChange={(v) => {
        setValue(v);
        onValueChange(v);
      }}
    />
  );
}

describe('Combobox', () => {
  it('opens, selects an option and shows its label', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    const trigger = screen.getByRole('combobox', { name: 'Location' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('Choose a location');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('option', { name: 'Fellowship Hall' }));

    expect(onValueChange).toHaveBeenCalledWith('fellowship-hall');
    expect(trigger).toHaveTextContent('Fellowship Hall');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('filters options by the search text and shows the empty text', async () => {
    const user = userEvent.setup();
    render(<Harness onValueChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox', { name: 'Location' }));
    await user.type(screen.getByPlaceholderText('Search…'), 'gar');
    expect(screen.getByRole('option', { name: 'Garage' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Fellowship Hall' })).not.toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText('Search…'));
    await user.type(screen.getByPlaceholderText('Search…'), 'attic');
    expect(screen.getByText('No location found.')).toBeInTheDocument();
  });

  it('selects with the keyboard', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Harness onValueChange={onValueChange} />);

    screen.getByRole('combobox', { name: 'Location' }).focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('fellowship-hall');
  });
});

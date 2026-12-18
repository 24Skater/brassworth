import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { DatePicker } from '@/components/ui/date-picker';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

function Harness({
  onChange,
  initial,
}: {
  onChange: (d: Date | undefined) => void;
  initial?: Date;
}) {
  const [value, setValue] = useState<Date | undefined>(initial);
  return (
    <DatePicker
      aria-label="Purchase date"
      value={value}
      disabledDates={{ after: new Date(2026, 2, 20) }}
      onChange={(d) => {
        setValue(d);
        onChange(d);
      }}
    />
  );
}

describe('DatePicker', () => {
  it('shows the placeholder when empty', () => {
    render(<DatePicker aria-label="Purchase date" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Purchase date' })).toHaveTextContent('Pick a date');
  });

  it('selects a day and shows it formatted', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} initial={new Date(2026, 2, 10)} />);

    const trigger = screen.getByRole('button', { name: 'Purchase date' });
    expect(trigger).toHaveTextContent('March 10th, 2026');

    await user.click(trigger);
    await user.click(screen.getByRole('gridcell', { name: '14' }));

    const picked = onChange.mock.lastCall?.[0] as Date;
    expect([picked.getFullYear(), picked.getMonth(), picked.getDate()]).toEqual([2026, 2, 14]);
    expect(trigger).toHaveTextContent('March 14th, 2026');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('does not select a disabled date', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} initial={new Date(2026, 2, 10)} />);

    await user.click(screen.getByRole('button', { name: 'Purchase date' }));
    const day = screen.getByRole('gridcell', { name: '25' });
    expect(day).toBeDisabled();
    await user.click(day);
    expect(onChange).not.toHaveBeenCalled();
  });
});

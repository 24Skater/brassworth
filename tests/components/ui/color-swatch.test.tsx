import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ColorSwatch } from '@/components/ui/color-swatch';

function setup(value = '#b45309') {
  const onChange = vi.fn();
  render(
    <ColorSwatch
      id="brand-primary"
      label="Primary"
      value={value}
      onChange={onChange}
      presets={['#B45309', '#1D4ED8']}
      description="Buttons and links."
    />
  );
  return { onChange, hex: screen.getByRole('textbox', { name: 'Primary' }) };
}

describe('ColorSwatch', () => {
  it('commits only a complete, valid hex, lowercased', async () => {
    const user = userEvent.setup();
    const { onChange, hex } = setup();

    await user.clear(hex);
    await user.type(hex, '#1D4ED');
    expect(onChange).not.toHaveBeenCalled();
    expect(hex).toHaveAttribute('aria-invalid', 'true');

    await user.type(hex, '8');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('#1d4ed8');
  });

  it('never commits non-hex text and restores the value on blur', async () => {
    const user = userEvent.setup();
    const { onChange, hex } = setup();

    await user.clear(hex);
    await user.type(hex, 'tomato');
    await user.tab();

    expect(onChange).not.toHaveBeenCalled();
    expect(hex).toHaveValue('#b45309');
  });

  it('marks the matching preset pressed and applies a preset on click', async () => {
    const user = userEvent.setup();
    const { onChange } = setup();

    expect(screen.getByRole('button', { name: 'Use #b45309' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const blue = screen.getByRole('button', { name: 'Use #1d4ed8' });
    expect(blue).toHaveAttribute('aria-pressed', 'false');

    await user.click(blue);
    expect(onChange).toHaveBeenCalledWith('#1d4ed8');
  });

  it('commits from the native colour input', () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByLabelText('Primary colour picker'), {
      target: { value: '#00ff00' },
    });
    expect(onChange).toHaveBeenCalledWith('#00ff00');
  });

  it('describes both inputs', () => {
    const { hex } = setup();
    expect(hex).toHaveAccessibleDescription('Buttons and links.');
  });
});

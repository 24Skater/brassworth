import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppearanceSettings } from '@/components/settings/AppearanceSettings';
import { ThemeProvider } from '@/components/ThemeProvider';
import { PALETTE_STORAGE_KEY, applyPalette } from '@/lib/theme/palette';

function renderSettings() {
  return render(
    <ThemeProvider>
      <AppearanceSettings />
    </ThemeProvider>
  );
}

const stored = () => localStorage.getItem(PALETTE_STORAGE_KEY);
const injected = () => document.getElementById('brassworth-palette');

describe('AppearanceSettings', () => {
  beforeEach(() => {
    localStorage.clear();
    applyPalette(null);
  });

  it('applies and saves a preset as soon as it is chosen', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole('button', { name: /harbor/i }));

    expect(JSON.parse(stored() ?? 'null')).toMatchObject({ primary: '#1d5fa8' });
    expect(injected()).not.toBeNull();
    expect(screen.getByRole('button', { name: /harbor/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers exactly three colours to pick', () => {
    renderSettings();

    for (const name of [/^primary$/i, /^accent$/i, /^neutral$/i]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
  });

  it('refuses a primary that looks like delete, and keeps what was saved', async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole('button', { name: /harbor/i }));
    const before = stored();

    const primary = screen.getByLabelText(/^primary$/i);
    await user.clear(primary);
    await user.type(primary, '#8b2323');

    expect(screen.getByRole('alert')).toHaveTextContent(/delete colour/i);
    expect(stored()).toBe(before);
  });

  it('resets to the stylesheet default, storing nothing', async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole('button', { name: /harbor/i }));

    await user.click(screen.getByRole('button', { name: /reset to default/i }));

    expect(stored()).toBeNull();
    expect(injected()).toBeNull();
  });
});

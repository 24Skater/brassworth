import { describe, it, expect, beforeEach } from 'vitest';
import {
  PRESETS,
  PALETTE_STORAGE_KEY,
  applyPalette,
  contrast,
  deriveVariables,
  hexToHsl,
  hslToHex,
  isPalette,
  loadPalette,
  paletteProblem,
  parseHslVar,
  savePalette,
  type Palette,
} from '@/lib/theme/palette';

function preset(name: string): Palette {
  const found = PRESETS.find((p) => p.name === name);
  if (!found) throw new Error(`No preset ${name}`);
  return found.palette;
}

/** Every fill/text pair the stylesheet promises is readable. */
const PAIRS = [
  ['--primary', '--primary-foreground'],
  // Links and ghost text draw primary straight onto the ground.
  ['--background', '--primary'],
  ['--sidebar-background', '--sidebar-primary'],
  ['--accent', '--accent-foreground'],
  ['--background', '--foreground'],
  ['--card', '--card-foreground'],
  ['--muted', '--muted-foreground'],
  ['--sidebar-primary', '--sidebar-primary-foreground'],
  ['--sidebar-background', '--sidebar-foreground'],
] as const;

function hueSweep(): Palette[] {
  const palettes: Palette[] = [];
  for (let h = 0; h < 360; h += 15) {
    for (const l of [20, 50, 80]) {
      const color = hslToHex({ h, s: 80, l });
      palettes.push({ primary: color, accent: color, neutral: color });
    }
  }
  return palettes;
}

describe('palette derivation', () => {
  it.each(['light', 'dark'] as const)('keeps every text pair at AA in %s mode', (mode) => {
    for (const palette of [...PRESETS.map((p) => p.palette), ...hueSweep()]) {
      const vars = deriveVariables(palette, mode);
      for (const [fill, text] of PAIRS) {
        const ratio = contrast(parseHslVar(vars[fill] ?? ''), parseHslVar(vars[text] ?? ''));
        expect(ratio, `${fill} on ${JSON.stringify(palette)} (${mode})`).toBeGreaterThanOrEqual(
          4.5
        );
      }
    }
  });

  it('refuses malformed colours instead of looping on them', () => {
    expect(() =>
      deriveVariables({ primary: '#zzzzzz', accent: '#000000', neutral: '#000000' }, 'light')
    ).toThrow(/#rrggbb/);
  });

  it('defines every variable the stylesheet does', () => {
    const vars = deriveVariables(preset('Workshop'), 'light');
    expect(Object.keys(vars)).toEqual(
      expect.arrayContaining(['--ring', '--input', '--popover', '--sidebar-ring'])
    );
    expect(Object.keys(vars)).not.toContain('--destructive');
  });

  it('round-trips hex through hsl closely', () => {
    // Whole-number HSL drifts a channel by a step or two, never more.
    const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const back = channels(hslToHex(hexToHsl('#1d5fa8')));
    channels('#1d5fa8').forEach((c, i) =>
      expect(Math.abs(c - (back[i] ?? 0))).toBeLessThanOrEqual(3)
    );
  });
});

describe('palette validation', () => {
  it('rejects anything that is not three hex colours', () => {
    expect(isPalette({ primary: '#fff', accent: '#000000', neutral: '#000000' })).toBe(false);
    expect(isPalette({ primary: 'red', accent: '#000000', neutral: '#000000' })).toBe(false);
    expect(isPalette(null)).toBe(false);
    expect(isPalette(preset('Harbor'))).toBe(true);
  });

  it('refuses a primary that would pass for the delete colour', () => {
    const lookalike = { ...preset('Workshop'), primary: '#8b2323' };
    expect(paletteProblem(lookalike)).toMatch(/delete colour/);
  });

  it('accepts every preset, including the default red', () => {
    for (const { palette } of PRESETS) expect(paletteProblem(palette)).toBeNull();
  });
});

describe('palette storage and application', () => {
  beforeEach(() => {
    localStorage.clear();
    applyPalette(null);
  });

  it('saves, loads and clears', () => {
    savePalette(preset('Harbor'));
    expect(loadPalette()).toEqual(preset('Harbor'));
    savePalette(null);
    expect(loadPalette()).toBeNull();
  });

  it('falls back to the default look on a tampered value', () => {
    localStorage.setItem(PALETTE_STORAGE_KEY, '{"primary":"</style>"}');
    expect(loadPalette()).toBeNull();
    localStorage.setItem(PALETTE_STORAGE_KEY, 'not json');
    expect(loadPalette()).toBeNull();
  });

  it('injects one style element for both modes and removes it on reset', () => {
    applyPalette(preset('Harbor'));
    applyPalette(preset('Orchard'));

    const styles = document.querySelectorAll('style#brassworth-palette');
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toContain(':root {');
    expect(styles[0]?.textContent).toContain('.dark {');

    applyPalette(null);
    expect(document.getElementById('brassworth-palette')).toBeNull();
  });
});

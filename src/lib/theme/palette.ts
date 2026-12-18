/**
 * The user palette: three colours, everything else derived.
 *
 * The user picks Primary (actions, focus ring), Accent (highlighted and
 * selected surfaces) and Neutral (a tint for grounds, cards and borders).
 * Every text colour is chosen for contrast, never picked, so a palette cannot
 * make the app unreadable. Destructive is not a role: it stays the stylesheet's
 * brown-red, and a primary too close to it is refused so deletes stay distinct.
 *
 * With no palette stored, nothing is injected and src/index.css is the look.
 */

export interface Palette {
  primary: string;
  accent: string;
  neutral: string;
}

export const PALETTE_STORAGE_KEY = 'brassworth-palette';
const STYLE_ELEMENT_ID = 'brassworth-palette';

/** WCAG AA for body text. */
const MIN_TEXT_CONTRAST = 4.5;

/** The stylesheet's destructive, light mode: 0 60% 34%. */
const DESTRUCTIVE = { h: 0, l: 34 };

const HEX = /^#[0-9a-f]{6}$/i;

export const PRESETS: ReadonlyArray<{ name: string; palette: Palette }> = [
  { name: 'Workshop', palette: { primary: '#d6301f', accent: '#e4ded6', neutral: '#57534e' } },
  { name: 'Harbor', palette: { primary: '#1d5fa8', accent: '#cfe3f5', neutral: '#4b5563' } },
  { name: 'Orchard', palette: { primary: '#2f7d32', accent: '#dcefd2', neutral: '#55594f' } },
  { name: 'Brass', palette: { primary: '#a86b12', accent: '#f3e2bf', neutral: '#5c544a' } },
  { name: 'Plum', palette: { primary: '#7b3fa0', accent: '#eadcf3', neutral: '#57525e' } },
];

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

const INK: Hsl = { h: 0, s: 0, l: 10 };
const BONE: Hsl = { h: 60, s: 5, l: 98 };

export function isPalette(value: unknown): value is Palette {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return [p.primary, p.accent, p.neutral].every((c) => typeof c === 'string' && HEX.test(c));
}

export function hexToHsl(hex: string): Hsl {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return {
    h: Math.round((h * 60 + 360) % 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

export function hslToHex(c: Hsl): string {
  return (
    '#' +
    hslToRgb(c)
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}

function luminance(c: Hsl): number {
  const linear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = hslToRgb(c);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrast(a: Hsl, b: Hsl): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Moves a fill's lightness until ink or bone text on it reaches AA, and
 * returns the fill with whichever text colour reads better.
 */
export function readable(fill: Hsl): { fill: Hsl; text: Hsl } {
  let current = fill;
  for (;;) {
    const onDark = contrast(current, BONE);
    const onLight = contrast(current, INK);
    const best = Math.max(onDark, onLight);
    if (best >= MIN_TEXT_CONTRAST || current.l <= 0 || current.l >= 100) {
      return { fill: current, text: onDark >= onLight ? BONE : INK };
    }
    // Push away from the middle, toward whichever text already wins.
    current = { ...current, l: current.l + (onDark >= onLight ? -1 : 1) };
  }
}

/**
 * Moves a fill's lightness until the given text on it, and the fill on each
 * ground, all reach AA. Light text darkens the fill; dark text lightens it.
 */
function fit(fill: Hsl, text: Hsl, grounds: Hsl[]): { fill: Hsl; text: Hsl } {
  const step = luminance(text) > 0.5 ? -1 : 1;
  let current = fill;
  while (
    current.l > 0 &&
    current.l < 100 &&
    [text, ...grounds].some((other) => contrast(current, other) < MIN_TEXT_CONTRAST)
  ) {
    current = { ...current, l: current.l + step };
  }
  return { fill: current, text };
}

const css = ({ h, s, l }: Hsl) => `${h} ${s}% ${l}%`;
const tint = (base: Hsl, maxSat: number, l: number): Hsl => ({
  h: base.h,
  s: Math.min(base.s, maxSat),
  l,
});

type Mode = 'light' | 'dark';

/** Every CSS variable the stylesheet defines, for one mode. */
export function deriveVariables(palette: Palette, mode: Mode): Record<string, string> {
  // Bad hex parses to NaN lightness, which no lightness loop could ever leave.
  if (!isPalette(palette)) throw new Error('A palette is three #rrggbb colours.');
  const dark = mode === 'dark';
  const p = hexToHsl(palette.primary);
  const a = hexToHsl(palette.accent);
  const n = hexToHsl(palette.neutral);

  const accent = readable(dark ? tint(a, 40, 22) : tint(a, 60, Math.max(a.l, 85)));

  const ground = tint(n, 12, dark ? 8 : 96);
  const surface = tint(n, 8, dark ? 11 : 100);
  const muted = tint(n, 10, dark ? 18 : 91);
  const border = tint(n, 8, dark ? 20 : 85);
  const text = tint(n, 5, dark ? 92 : 10);
  const mutedText = tint(n, 8, dark ? 62 : 38);

  // Primary is also link text on the ground, so it must read there too: bone
  // text on a darker fill in light mode, ink on a lighter one in dark mode.
  const primary = fit(p, dark ? INK : BONE, [ground]);

  // The sidebar is dark in both modes, so its primary always takes ink text.
  const sidebar = tint(n, 8, dark ? 10 : 12);
  const sidebarAccent = tint(n, 8, dark ? 16 : 18);
  const sidebarPrimary = fit(p, INK, [sidebar]);

  return {
    '--background': css(ground),
    '--foreground': css(text),
    '--card': css(surface),
    '--card-foreground': css(text),
    '--popover': css(surface),
    '--popover-foreground': css(text),
    '--primary': css(primary.fill),
    '--primary-foreground': css(primary.text),
    '--secondary': css(muted),
    '--secondary-foreground': css(text),
    '--muted': css(muted),
    '--muted-foreground': css(mutedText),
    '--accent': css(accent.fill),
    '--accent-foreground': css(accent.text),
    '--border': css(border),
    '--input': css(border),
    '--ring': css(primary.fill),
    '--sidebar-background': css(sidebar),
    '--sidebar-foreground': css(tint(n, 5, 90)),
    '--sidebar-primary': css(sidebarPrimary.fill),
    '--sidebar-primary-foreground': css(sidebarPrimary.text),
    '--sidebar-accent': css(sidebarAccent),
    '--sidebar-accent-foreground': css(tint(n, 5, 92)),
    '--sidebar-border': css(tint(n, 8, dark ? 18 : 20)),
    '--sidebar-ring': css(sidebarPrimary.fill),
  };
}

/** Null when usable, otherwise why not, in words for the Settings screen. */
export function paletteProblem(palette: Palette): string | null {
  if (!isPalette(palette)) return 'Each colour must be a six-digit hex value, like #1d5fa8.';
  const primary = parseHslVar(deriveVariables(palette, 'light')['--primary'] ?? '');
  const gap = Math.abs(primary.h - DESTRUCTIVE.h);
  const hueGap = Math.min(gap, 360 - gap);
  if (primary.s > 30 && hueGap < 20 && Math.abs(primary.l - DESTRUCTIVE.l) < 10) {
    return 'That primary is too close to the delete colour. Pick a brighter or different hue.';
  }
  return null;
}

/** Reads a stylesheet value such as `6 75% 48%` back into numbers. */
export function parseHslVar(value: string): Hsl {
  const [h = 0, s = 0, l = 0] = value.replace(/%/g, '').split(' ').map(Number);
  return { h, s, l };
}

function block(selector: string, vars: Record<string, string>): string {
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ');
  return `${selector} { ${body} }`;
}

/** Applies a palette to the document, or removes it with null. */
export function applyPalette(palette: Palette | null, doc: Document = document): void {
  doc.getElementById(STYLE_ELEMENT_ID)?.remove();
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (!palette) {
    meta?.setAttribute('content', '#1a1a1a');
    return;
  }
  const style = doc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = [
    block(':root', deriveVariables(palette, 'light')),
    block('.dark', deriveVariables(palette, 'dark')),
  ].join('\n');
  doc.head.appendChild(style);
  // The installed app's title bar follows the sidebar ink, as #1a1a1a does by default.
  meta?.setAttribute('content', hslToHex(tint(hexToHsl(palette.neutral), 8, 12)));
}

export function loadPalette(storage: Storage = localStorage): Palette | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PALETTE_STORAGE_KEY) ?? 'null');
    // Stored values are untrusted: a bad one falls back to the default look.
    return isPalette(parsed) && !paletteProblem(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function savePalette(palette: Palette | null, storage: Storage = localStorage): void {
  if (palette) storage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
  else storage.removeItem(PALETTE_STORAGE_KEY);
}

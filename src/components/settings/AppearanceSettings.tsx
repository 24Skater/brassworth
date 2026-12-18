import { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ColorSwatch } from '@/components/ui/color-swatch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { cn } from '@/lib/utils';
import {
  PRESETS,
  applyPalette,
  loadPalette,
  paletteProblem,
  savePalette,
  type Palette,
} from '@/lib/theme/palette';

const DEFAULT: Palette = PRESETS[0]?.palette ?? {
  primary: '#d6301f',
  accent: '#e4ded6',
  neutral: '#57534e',
};

const ROLES: ReadonlyArray<{ key: keyof Palette; label: string; description: string }> = [
  { key: 'primary', label: 'Primary', description: 'Buttons, links and the focus ring.' },
  { key: 'accent', label: 'Accent', description: 'Highlighted and selected surfaces.' },
  { key: 'neutral', label: 'Neutral', description: 'A tint for the page, cards and borders.' },
];

const samePalette = (a: Palette, b: Palette) =>
  a.primary === b.primary && a.accent === b.accent && a.neutral === b.neutral;

/**
 * Three colours, applied as they are picked. A palette the engine refuses is
 * shown with the reason and neither applied nor saved, so what is on screen is
 * always what is stored.
 */
export function AppearanceSettings() {
  const [stored, setStored] = useState<Palette | null>(() => loadPalette());
  const [draft, setDraft] = useState<Palette>(stored ?? DEFAULT);
  const problem = paletteProblem(draft);

  const choose = (next: Palette) => {
    setDraft(next);
    if (paletteProblem(next)) return;
    // The default needs no override: the stylesheet already is the default.
    const toStore = samePalette(next, DEFAULT) ? null : next;
    savePalette(toStore);
    applyPalette(toStore);
    setStored(toStore);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Pick up to three colours. Text colours follow automatically so everything stays
              readable, in light and dark. Saved on this device.
            </CardDescription>
          </div>
          <ThemeToggle />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <section aria-labelledby="palette-presets" className="space-y-2">
          <h3 id="palette-presets" className="text-sm font-medium">
            Presets
          </h3>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(({ name, palette }) => {
              const selected = samePalette(palette, draft);
              return (
                <Button
                  key={name}
                  type="button"
                  variant="outline"
                  aria-pressed={selected}
                  onClick={() => choose(palette)}
                  className={cn(selected && 'border-primary')}
                >
                  <span aria-hidden className="flex -space-x-1">
                    {[palette.primary, palette.accent, palette.neutral].map((c) => (
                      <span
                        key={c}
                        className="h-4 w-4 rounded-full border border-background"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </span>
                  {name}
                  {selected && <Check aria-hidden />}
                </Button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-3">
          {ROLES.map(({ key, label, description }) => (
            <ColorSwatch
              key={key}
              id={`palette-${key}`}
              label={label}
              description={description}
              value={draft[key]}
              onChange={(hex) => choose({ ...draft, [key]: hex })}
            />
          ))}
        </div>

        {problem && (
          <Alert variant="destructive">
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        )}

        <section aria-label="Preview" className="flex flex-wrap items-center gap-3">
          <Button type="button">Add item</Button>
          <Button type="button" variant="outline">
            Export
          </Button>
          <Button type="button" variant="link">
            View receipt
          </Button>
          <Badge>Power Tools</Badge>
          <Badge variant="secondary">Garage</Badge>
        </section>

        <Button
          type="button"
          variant="ghost"
          disabled={!stored && samePalette(draft, DEFAULT)}
          onClick={() => choose(DEFAULT)}
        >
          <RotateCcw aria-hidden /> Reset to default
        </Button>
      </CardContent>
    </Card>
  );
}

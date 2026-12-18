import * as React from 'react';

import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface ColorSwatchProps {
  id?: string;
  label: string;
  /** #rrggbb */
  value: string;
  onChange: (hex: string) => void;
  presets?: string[];
  description?: string;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Colour picker: native colour input behind a swatch, a hex field and optional presets. */
function ColorSwatch({ id, label, value, onChange, presets, description }: ColorSwatchProps) {
  const generated = React.useId();
  const baseId = id ?? generated;
  const hexId = `${baseId}-hex`;
  const descriptionId = description ? `${baseId}-description` : undefined;
  const [draft, setDraft] = React.useState(value);
  const current = value.toLowerCase();

  // Keep the text field in step when the value changes from outside (picker, preset, parent).
  React.useEffect(() => setDraft(value), [value]);

  const commit = (hex: string) => {
    if (HEX_RE.test(hex)) onChange(hex.toLowerCase());
  };

  const draftInvalid = !HEX_RE.test(draft);

  return (
    <div className="space-y-2">
      <Label htmlFor={hexId}>{label}</Label>
      <div className="flex items-center gap-2">
        <label
          className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-md border border-input shadow-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
          style={{ backgroundColor: value }}
        >
          <span className="sr-only">{`${label} colour picker`}</span>
          <input
            id={baseId}
            type="color"
            value={current}
            onChange={(e) => commit(e.target.value)}
            aria-describedby={descriptionId}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <Input
          id={hexId}
          value={draft}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={descriptionId}
          aria-invalid={draftInvalid || undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setDraft(value)}
          className="w-28 font-mono"
        />
      </div>
      {presets?.length ? (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const hex = preset.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Use ${hex}`}
                aria-pressed={hex === current}
                onClick={() => commit(hex)}
                style={{ backgroundColor: hex }}
                className={cn(
                  'h-6 w-6 rounded-full border border-input ring-offset-background transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  hex === current && 'ring-2 ring-ring ring-offset-2'
                )}
              />
            );
          })}
        </div>
      ) : null}
      {description ? (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
ColorSwatch.displayName = 'ColorSwatch';

export { ColorSwatch };

import * as React from 'react';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  /** Offered through a native datalist as the user types. */
  suggestions?: string[];
  id?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  disabled?: boolean;
  className?: string;
}

/** Free-text tags: Enter or comma adds, Backspace on an empty input removes the last one. */
const TagInput = React.forwardRef<HTMLInputElement, TagInputProps>(
  (
    {
      value,
      onChange,
      placeholder = 'Add a tag…',
      maxTags,
      suggestions,
      id,
      'aria-label': ariaLabel,
      'aria-describedby': ariaDescribedBy,
      disabled,
      className,
    },
    ref
  ) => {
    const [draft, setDraft] = React.useState('');
    const listId = React.useId();
    const atLimit = maxTags !== undefined && value.length >= maxTags;

    const addTag = (raw: string) => {
      const tag = raw.trim();
      if (!tag || atLimit) return;
      const exists = value.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (!exists) onChange([...value, tag]);
      setDraft('');
    };

    const removeTag = (index: number) => onChange(value.filter((_, i) => i !== index));

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        addTag(draft);
      } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
        removeTag(value.length - 1);
      }
    };

    const available = suggestions?.filter(
      (s) => !value.some((t) => t.toLowerCase() === s.toLowerCase())
    );

    return (
      <div
        className={cn(
          'flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
          disabled && 'cursor-not-allowed opacity-50',
          className
        )}
      >
        {value.map((tag, i) => (
          <Badge key={tag} variant="secondary" className="gap-1 pr-1">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              disabled={disabled}
              onClick={() => removeTag(i)}
              className="rounded-sm opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        <input
          ref={ref}
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => addTag(draft)}
          placeholder={atLimit ? undefined : placeholder}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          list={available?.length ? listId : undefined}
          disabled={disabled}
          className="min-w-[8rem] flex-1 bg-transparent outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
        {available?.length ? (
          <datalist id={listId}>
            {available.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        ) : null}
      </div>
    );
  }
);
TagInput.displayName = 'TagInput';

export { TagInput };

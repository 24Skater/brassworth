import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';

import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

interface FieldContextValue {
  id: string;
  descriptionId: string;
  errorId: string;
  hasDescription: boolean;
  hasError: boolean;
  setHasDescription: (value: boolean) => void;
  setHasError: (value: boolean) => void;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

function useField(): FieldContextValue {
  const ctx = React.useContext(FieldContext);
  if (!ctx) throw new Error('Field parts must be used inside <Field>');
  return ctx;
}

export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Id given to the control; generated when omitted. */
  id?: string;
}

/** Groups a label, one control, a description and an error, and wires their ARIA ids. */
const Field = React.forwardRef<HTMLDivElement, FieldProps>(({ id, className, ...props }, ref) => {
  const generated = React.useId();
  const controlId = id ?? generated;
  const [hasDescription, setHasDescription] = React.useState(false);
  const [hasError, setHasError] = React.useState(false);
  const value = React.useMemo(
    () => ({
      id: controlId,
      descriptionId: `${controlId}-description`,
      errorId: `${controlId}-error`,
      hasDescription,
      hasError,
      setHasDescription,
      setHasError,
    }),
    [controlId, hasDescription, hasError]
  );
  return (
    <FieldContext.Provider value={value}>
      <div ref={ref} className={cn('space-y-2', className)} {...props} />
    </FieldContext.Provider>
  );
});
Field.displayName = 'Field';

const FieldLabel = React.forwardRef<
  React.ElementRef<typeof Label>,
  React.ComponentPropsWithoutRef<typeof Label>
>(({ className, ...props }, ref) => {
  const { id, hasError } = useField();
  return (
    <Label
      ref={ref}
      htmlFor={id}
      className={cn(hasError && 'text-destructive', className)}
      {...props}
    />
  );
});
FieldLabel.displayName = 'FieldLabel';

/** Wraps any single control element and gives it id, aria-describedby and aria-invalid. */
const FieldControl = React.forwardRef<
  React.ElementRef<typeof Slot>,
  React.ComponentPropsWithoutRef<typeof Slot>
>((props, ref) => {
  const { id, descriptionId, errorId, hasDescription, hasError } = useField();
  const describedBy =
    [hasDescription && descriptionId, hasError && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <Slot
      ref={ref}
      id={id}
      aria-describedby={describedBy}
      aria-invalid={hasError || undefined}
      {...props}
    />
  );
});
FieldControl.displayName = 'FieldControl';

const FieldDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => {
  const { descriptionId, setHasDescription } = useField();
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);
  return (
    <p
      ref={ref}
      id={descriptionId}
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
});
FieldDescription.displayName = 'FieldDescription';

/** Renders nothing when it has no children, so the control is only invalid while a message shows. */
const FieldError = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, children, ...props }, ref) => {
  const { errorId, setHasError } = useField();
  const show = children !== undefined && children !== null && children !== false && children !== '';
  React.useEffect(() => {
    setHasError(show);
    return () => setHasError(false);
  }, [show, setHasError]);
  if (!show) return null;
  return (
    <p
      ref={ref}
      id={errorId}
      role="alert"
      className={cn('text-sm font-medium text-destructive', className)}
      {...props}
    >
      {children}
    </p>
  );
});
FieldError.displayName = 'FieldError';

export { Field, FieldLabel, FieldControl, FieldDescription, FieldError };

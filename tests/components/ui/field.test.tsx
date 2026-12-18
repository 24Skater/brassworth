import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  Field,
  FieldControl,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';

function ItemName({ error }: { error?: string }) {
  return (
    <Field id="item-name">
      <FieldLabel>Item name</FieldLabel>
      <FieldControl>
        <Input />
      </FieldControl>
      <FieldDescription>Shown on labels and reports.</FieldDescription>
      <FieldError>{error}</FieldError>
    </Field>
  );
}

describe('Field', () => {
  it('labels the control and points it at the description', () => {
    render(<ItemName />);
    const input = screen.getByLabelText('Item name');
    expect(input).toHaveAttribute('id', 'item-name');
    expect(input).toHaveAccessibleDescription('Shown on labels and reports.');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('marks the control invalid and describes it by the error', () => {
    render(<ItemName error="Name is required" />);
    const input = screen.getByLabelText('Item name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Shown on labels and reports. Name is required');
    expect(screen.getByRole('alert')).toHaveTextContent('Name is required');
  });

  it('clears the invalid state when the error goes away', () => {
    const { rerender } = render(<ItemName error="Name is required" />);
    rerender(<ItemName />);
    expect(screen.getByLabelText('Item name')).not.toHaveAttribute('aria-invalid');
  });

  it('generates an id when none is given', () => {
    render(
      <Field>
        <FieldLabel>Serial</FieldLabel>
        <FieldControl>
          <Input />
        </FieldControl>
      </Field>
    );
    expect(screen.getByLabelText('Serial').id).toBeTruthy();
  });
});

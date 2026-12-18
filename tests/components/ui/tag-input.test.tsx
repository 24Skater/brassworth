import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { TagInput } from '@/components/ui/tag-input';

function Harness({ initial = [], maxTags }: { initial?: string[]; maxTags?: number }) {
  const [tags, setTags] = useState(initial);
  return (
    <>
      <TagInput aria-label="Tags" value={tags} onChange={setTags} maxTags={maxTags} />
      <output data-testid="tags">{tags.join('|')}</output>
    </>
  );
}

const tags = () => screen.getByTestId('tags').textContent;

describe('TagInput', () => {
  it('adds trimmed tags on Enter and comma', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole('textbox', { name: 'Tags' });

    await user.type(input, '  power tools {Enter}');
    await user.type(input, 'garage,');

    expect(tags()).toBe('power tools|garage');
    expect(input).toHaveValue('');
  });

  it('ignores empty and case-insensitive duplicate tags', async () => {
    const user = userEvent.setup();
    render(<Harness initial={['Garage']} />);
    const input = screen.getByRole('textbox', { name: 'Tags' });

    await user.type(input, 'garage{Enter}   {Enter}');
    expect(tags()).toBe('Garage');
  });

  it('removes the last tag with Backspace on an empty input', async () => {
    const user = userEvent.setup();
    render(<Harness initial={['audio', 'sanctuary']} />);

    await user.type(screen.getByRole('textbox', { name: 'Tags' }), '{Backspace}');
    expect(tags()).toBe('audio');
  });

  it('removes a tag with its labelled button', async () => {
    const user = userEvent.setup();
    render(<Harness initial={['audio', 'sanctuary']} />);

    await user.click(screen.getByRole('button', { name: 'Remove audio' }));
    expect(tags()).toBe('sanctuary');
  });

  it('stops adding at maxTags', async () => {
    const user = userEvent.setup();
    render(<Harness initial={['a', 'b']} maxTags={2} />);

    await user.type(screen.getByRole('textbox', { name: 'Tags' }), 'c{Enter}');
    expect(tags()).toBe('a|b');
  });
});

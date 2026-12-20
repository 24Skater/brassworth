import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from '@/lib/safeUrl';

describe('safeHttpUrl', () => {
  it.each([
    'https://example.com/manual.pdf',
    'http://192.168.1.10:8080/parts',
    'HTTPS://EXAMPLE.COM/',
  ])('keeps %s', (url) => {
    expect(safeHttpUrl(url)).toBe(url);
  });

  it('trims surrounding whitespace', () => {
    expect(safeHttpUrl('  https://example.com/a  ')).toBe('https://example.com/a');
  });

  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'ftp://example.com/x',
    'blob:https://example.com/uuid',
    '//example.com/protocol-relative',
    '/items/relative',
    'not a url',
    '',
  ])('drops %s', (url) => {
    expect(safeHttpUrl(url)).toBeUndefined();
  });

  it.each([undefined, null, 42, {}, ['https://example.com']])('drops non-string %s', (value) => {
    expect(safeHttpUrl(value)).toBeUndefined();
  });

  it('drops a URL longer than 2000 characters', () => {
    expect(safeHttpUrl(`https://example.com/${'a'.repeat(2000)}`)).toBeUndefined();
  });
});

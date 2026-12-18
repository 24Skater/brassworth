import { describe, it, expect } from 'vitest';
import { currencyCodes, formatMoney } from '@/lib/money';

describe('formatMoney', () => {
  it('formats in dollars by default', () => {
    expect(formatMoney(1234.5)).toMatch(/\$1,234\.50/);
  });

  it('uses the given currency symbol without converting the amount', () => {
    expect(formatMoney(10, 'EUR')).toMatch(/€/);
    expect(formatMoney(10, 'EUR')).toMatch(/10/);
  });

  it('falls back to dollars for an unknown code instead of throwing mid-render', () => {
    expect(formatMoney(5, 'NOPE')).toMatch(/\$5\.00/);
  });
});

describe('currencyCodes', () => {
  it('offers the common currencies', () => {
    expect(currencyCodes()).toEqual(expect.arrayContaining(['USD', 'EUR', 'GBP']));
  });
});

export const DEFAULT_CURRENCY = 'USD';

// shortcut: fallback list for browsers without Intl.supportedValuesOf (pre-2022); drop it once they age out.
const COMMON_CURRENCIES = [
  'AUD',
  'BRL',
  'CAD',
  'CHF',
  'CNY',
  'EUR',
  'GBP',
  'INR',
  'JPY',
  'MXN',
  'NZD',
  'USD',
];

/** Every ISO 4217 code the browser can format, for the currency picker. */
export function currencyCodes(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
  return intl.supportedValuesOf?.('currency') ?? COMMON_CURRENCIES;
}

/**
 * Format an amount in the property's currency. Only the symbol changes:
 * stored amounts are never converted. An unknown code falls back to USD
 * rather than throwing in the middle of a render.
 */
export function formatMoney(value: number, currency: string = DEFAULT_CURRENCY): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: DEFAULT_CURRENCY,
    }).format(value);
  }
}

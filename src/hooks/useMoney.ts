import { useCallback } from 'react';
import { useCurrentCurrency } from '@/contexts/OrganizationContext';
import { formatMoney } from '@/lib/money';

/** A money formatter bound to the current property's currency. */
export function useMoney(): (value: number) => string {
  const currency = useCurrentCurrency();
  return useCallback((value: number) => formatMoney(value, currency), [currency]);
}

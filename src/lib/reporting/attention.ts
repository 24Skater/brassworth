import type { Item, ItemEvent } from '@/types';
import { overdueItems, statusFor } from '@/lib/lifecycle';
import { isHeld } from '@/lib/reporting';

/**
 * What on the dashboard needs looking at: things out past their due date and
 * warranties about to run out (or that just did). Pure, so the clock is passed in.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far ahead, and how far back, a warranty end date is worth mentioning. */
export const WARRANTY_WINDOW_DAYS = 30;

export type AttentionReason =
  | 'LOAN_OVERDUE'
  | 'REPAIR_OVERDUE'
  | 'WARRANTY_ENDING'
  | 'WARRANTY_EXPIRED';

export interface AttentionEntry {
  itemId: string;
  itemName: string;
  reason: AttentionReason;
  /** The due date or warranty end date the entry is about. */
  date: string;
  /** Who has it, for overdue loans and repairs. */
  holder?: string;
  /** Whole days from today to `date`; negative once it has passed. */
  days: number;
}

export const ATTENTION_LABELS: Record<AttentionReason, string> = {
  LOAN_OVERDUE: 'Loan overdue',
  REPAIR_OVERDUE: 'Repair overdue',
  WARRANTY_ENDING: 'Warranty ending',
  WARRANTY_EXPIRED: 'Warranty expired',
};

const ORDER: Record<AttentionReason, number> = {
  LOAN_OVERDUE: 0,
  REPAIR_OVERDUE: 1,
  WARRANTY_ENDING: 2,
  WARRANTY_EXPIRED: 3,
};

/**
 * Whole days from today until a warranty end date, counted by calendar date so
 * a warranty ending today is 0 rather than already expired. Undefined when the
 * date is missing or unreadable.
 */
export function warrantyDaysLeft(
  warrantyUntil: string | undefined,
  now: Date = new Date()
): number | undefined {
  if (!warrantyUntil) return undefined;
  const end = Date.parse(`${warrantyUntil.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(end)) return undefined;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - today) / DAY_MS);
}

/** A short note on how close a warranty is to ending, or nothing when it is far off. */
export function warrantyNote(
  warrantyUntil: string | undefined,
  now: Date = new Date()
): string | undefined {
  const days = warrantyDaysLeft(warrantyUntil, now);
  if (days === undefined) return undefined;
  if (days < 0) return 'expired';
  if (days === 0) return 'ends today';
  if (days === 1) return 'ends tomorrow';
  if (days <= WARRANTY_WINDOW_DAYS) return `ends in ${days} days`;
  return undefined;
}

/** Show an ISO date as the calendar day it names, whatever the local time zone. */
export function formatDay(isoDate: string): string {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, {
    timeZone: 'UTC',
  });
}

export function needsAttention(
  items: readonly Item[],
  byItem: Map<string, ItemEvent[]>,
  now: Date = new Date()
): AttentionEntry[] {
  const held = new Map(
    items.filter((item) => isHeld(item, byItem.get(item.id))).map((item) => [item.id, item])
  );
  const entries: AttentionEntry[] = [];

  for (const { itemId, holder, expectedBackOn } of overdueItems(byItem, now)) {
    const item = held.get(itemId);
    if (!item) continue;
    entries.push({
      itemId,
      itemName: item.name,
      reason: statusFor(byItem, itemId) === 'IN_REPAIR' ? 'REPAIR_OVERDUE' : 'LOAN_OVERDUE',
      date: expectedBackOn,
      holder,
      days: Math.floor((Date.parse(expectedBackOn) - now.getTime()) / DAY_MS),
    });
  }

  for (const item of held.values()) {
    const until = item.warrantyUntil;
    const days = warrantyDaysLeft(until, now);
    if (!until || days === undefined || Math.abs(days) > WARRANTY_WINDOW_DAYS) continue;
    entries.push({
      itemId: item.id,
      itemName: item.name,
      reason: days >= 0 ? 'WARRANTY_ENDING' : 'WARRANTY_EXPIRED',
      date: until,
      days,
    });
  }

  return entries.sort(
    (a, b) =>
      ORDER[a.reason] - ORDER[b.reason] ||
      // Recently expired reads best newest first; everything else soonest first.
      (a.reason === 'WARRANTY_EXPIRED' ? b.days - a.days : a.days - b.days)
  );
}

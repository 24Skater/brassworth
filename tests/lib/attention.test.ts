import { describe, it, expect } from 'vitest';
import { groupByItem } from '@/lib/lifecycle';
import { needsAttention, warrantyDaysLeft, warrantyNote } from '@/lib/reporting/attention';
import type { Item, ItemEvent, ItemEventType } from '@/types';

const NOW = new Date(2026, 5, 15, 12); // 15 June 2026, local noon

function item(id: string, overrides: Partial<Item> = {}): Item {
  return {
    id,
    organizationId: 'org-1',
    name: `Item ${id}`,
    condition: 'GOOD',
    quantity: 1,
    isArchived: false,
    tags: [],
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function event(itemId: string, type: ItemEventType, extra: Partial<ItemEvent> = {}): ItemEvent {
  return {
    id: `${itemId}-${type}`,
    itemId,
    organizationId: 'org-1',
    type,
    occurredAt: '2026-05-01T00:00:00.000Z',
    createdAt: '2026-05-01T00:00:00.000Z',
    ...extra,
  };
}

describe('warrantyDaysLeft', () => {
  it('counts calendar days, so a warranty ending today has 0 left', () => {
    expect(warrantyDaysLeft('2026-06-15', NOW)).toBe(0);
    expect(warrantyDaysLeft('2026-06-25', NOW)).toBe(10);
    expect(warrantyDaysLeft('2026-06-14', NOW)).toBe(-1);
  });

  it('ignores a missing or unreadable date', () => {
    expect(warrantyDaysLeft(undefined, NOW)).toBeUndefined();
    expect(warrantyDaysLeft('not a date', NOW)).toBeUndefined();
  });
});

describe('warrantyNote', () => {
  it('describes how close the end is', () => {
    expect(warrantyNote('2026-06-14', NOW)).toBe('expired');
    expect(warrantyNote('2026-06-15', NOW)).toBe('ends today');
    expect(warrantyNote('2026-06-16', NOW)).toBe('ends tomorrow');
    expect(warrantyNote('2026-07-01', NOW)).toBe('ends in 16 days');
  });

  it('says nothing about a warranty far off', () => {
    expect(warrantyNote('2027-06-15', NOW)).toBeUndefined();
  });
});

describe('needsAttention', () => {
  it('flags overdue loans and repairs, and tells them apart', () => {
    const items = [item('loan'), item('repair'), item('fine')];
    const byItem = groupByItem([
      event('loan', 'LOANED_OUT', { counterparty: 'Chris', expectedBackOn: '2026-06-01' }),
      event('repair', 'SENT_FOR_REPAIR', { expectedBackOn: '2026-06-10' }),
      event('fine', 'LOANED_OUT', { expectedBackOn: '2026-07-01' }),
    ]);

    const entries = needsAttention(items, byItem, NOW);

    expect(entries.map((e) => [e.itemId, e.reason])).toEqual([
      ['loan', 'LOAN_OVERDUE'],
      ['repair', 'REPAIR_OVERDUE'],
    ]);
    expect(entries[0]?.holder).toBe('Chris');
  });

  it('drops a loan once it is returned', () => {
    const byItem = groupByItem([
      event('a', 'LOANED_OUT', { expectedBackOn: '2026-06-01' }),
      event('a', 'RETURNED', { occurredAt: '2026-06-02T00:00:00.000Z' }),
    ]);

    expect(needsAttention([item('a')], byItem, NOW)).toEqual([]);
  });

  it('lists warranties within 30 days either side, soonest ending first', () => {
    const items = [
      item('later', { warrantyUntil: '2026-07-10' }),
      item('soon', { warrantyUntil: '2026-06-20' }),
      item('lapsed', { warrantyUntil: '2026-06-01' }),
      item('far', { warrantyUntil: '2026-09-01' }),
      item('long-gone', { warrantyUntil: '2026-01-01' }),
    ];

    const entries = needsAttention(items, new Map(), NOW);

    expect(entries.map((e) => [e.itemId, e.reason])).toEqual([
      ['soon', 'WARRANTY_ENDING'],
      ['later', 'WARRANTY_ENDING'],
      ['lapsed', 'WARRANTY_EXPIRED'],
    ]);
  });

  it('ignores archived, sold and lost items', () => {
    const items = [
      item('archived', { isArchived: true, warrantyUntil: '2026-06-20' }),
      item('sold', { warrantyUntil: '2026-06-20' }),
    ];
    const byItem = groupByItem([event('sold', 'SOLD')]);

    expect(needsAttention(items, byItem, NOW)).toEqual([]);
  });

  it('is empty when nothing needs attention', () => {
    expect(needsAttention([item('a')], new Map(), NOW)).toEqual([]);
  });
});

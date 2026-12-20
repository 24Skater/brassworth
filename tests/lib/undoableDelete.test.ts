import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const deleteItem = vi.hoisted(() => vi.fn<(id: string) => Promise<void>>());
vi.mock('@/lib/storage', () => ({ storage: { deleteItem } }));

import {
  scheduleDelete,
  flushPendingDeletes,
  isPendingDelete,
  UNDO_WINDOW_MS,
} from '@/lib/undoableDelete';

describe('undoable delete', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    deleteItem.mockReset().mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await flushPendingDeletes();
    vi.useRealTimers();
  });

  it('deletes nothing until the undo window ends, then deletes every item', async () => {
    const onSettled = vi.fn();
    scheduleDelete(['a', 'b'], { onError: vi.fn(), onSettled });

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS - 1);
    expect(deleteItem).not.toHaveBeenCalled();
    expect(isPendingDelete('a')).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    expect(deleteItem.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
    expect(onSettled).toHaveBeenCalledOnce();
    expect(isPendingDelete('a')).toBe(false);
  });

  it('never deletes once undone', async () => {
    const handle = scheduleDelete(['a'], { onError: vi.fn() });

    expect(handle.undo()).toBe(true);
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS * 2);

    expect(deleteItem).not.toHaveBeenCalled();
    expect(isPendingDelete('a')).toBe(false);
  });

  it('cannot be undone after it ran', async () => {
    const handle = scheduleDelete(['a'], { onError: vi.fn() });
    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);

    expect(handle.undo()).toBe(false);
  });

  it('flushes at once, and only deletes once', async () => {
    scheduleDelete(['a'], { onError: vi.fn() });

    await flushPendingDeletes();
    expect(deleteItem).toHaveBeenCalledWith('a');

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);
    expect(deleteItem).toHaveBeenCalledTimes(1);
  });

  it('runs waiting deletes when the page is hidden', async () => {
    scheduleDelete(['a'], { onError: vi.fn() });

    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(0);

    expect(deleteItem).toHaveBeenCalledWith('a');
  });

  it('reports a failed delete so the item can come back', async () => {
    const boom = new Error('offline');
    deleteItem.mockRejectedValueOnce(boom);
    const onError = vi.fn();
    scheduleDelete(['a'], { onError });

    await vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS);

    expect(onError).toHaveBeenCalledWith(boom);
  });
});

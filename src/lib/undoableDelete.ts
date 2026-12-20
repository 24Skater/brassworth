import { storage } from '@/lib/storage';

/** How long the Undo toast stays up, and so how long a delete waits. */
export const UNDO_WINDOW_MS = 6000;

interface PendingDelete {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
  onError: (error: unknown) => void;
  onSettled: () => void;
}

export interface ScheduledDelete {
  /** Cancel the delete. Returns false when it already ran. */
  undo: () => boolean;
  /** Delete now instead of waiting out the window. */
  flush: () => Promise<void>;
}

const pending = new Set<PendingDelete>();

async function run(entry: PendingDelete): Promise<void> {
  clearTimeout(entry.timer);
  // Undone, or already run by an earlier flush.
  if (!pending.delete(entry)) return;
  entry.onSettled();
  const results = await Promise.allSettled(entry.ids.map((id) => storage.deleteItem(id)));
  const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failure) entry.onError(failure.reason);
}

/**
 * Delete items after the undo window, unless undone first.
 *
 * Nothing touches storage until the window ends, so Undo needs no restore:
 * the items were never gone. `onSettled` runs as the delete starts (to close
 * the toast); `onError` runs if any item could not be deleted.
 */
export function scheduleDelete(
  ids: string[],
  options: { onError: (error: unknown) => void; onSettled?: () => void }
): ScheduledDelete {
  const entry: PendingDelete = {
    ids,
    onError: options.onError,
    onSettled: options.onSettled ?? (() => {}),
    timer: setTimeout(() => void run(entry), UNDO_WINDOW_MS),
  };
  pending.add(entry);
  return {
    undo: () => {
      clearTimeout(entry.timer);
      return pending.delete(entry);
    },
    flush: () => run(entry),
  };
}

/** True while an item is waiting out its undo window, so lists can keep it hidden. */
export function isPendingDelete(id: string): boolean {
  return [...pending].some((entry) => entry.ids.includes(id));
}

/** Run every waiting delete now: on leaving the page or the screen. */
export async function flushPendingDeletes(): Promise<void> {
  await Promise.all([...pending].map(run));
}

// shortcut: a delete started during pagehide may not finish before the tab dies; the item then
// simply survives. Persist pending ids and replay them on next load if that ever matters.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flushPendingDeletes());
}

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, screen, waitFor } from '@testing-library/react';
import { useToast } from '@/hooks/use-toast';
import userEvent from '@testing-library/user-event';
import { renderPage, seed, TEST_ORG } from '../helpers/renderPage';
import { storage } from '@/lib/storage';
import Items from '@/pages/Items';
import { Toaster } from '@/components/ui/sonner';
import type { Item } from '@/types';
import { csvToRecords, downloadCsv } from '@/lib/csv';

// jsdom cannot save a file, so the download is stubbed and the CSV it was
// given is what the tests assert on.
vi.mock('@/lib/csv', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/csv')>();
  return { ...actual, downloadCsv: vi.fn() };
});

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'a',
    organizationId: TEST_ORG.id,
    name: 'Cordless Drill',
    brand: 'Milwaukee',
    condition: 'GOOD',
    quantity: 1,
    isArchived: false,
    tags: [],
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

async function seedItems(items: Item[]): Promise<void> {
  await seed();
  await storage.setCategories([
    { id: 'c1', organizationId: TEST_ORG.id, name: 'Power Tools' },
    { id: 'c2', organizationId: TEST_ORG.id, name: 'Bench Tools' },
  ]);
  await storage.setLocations([{ id: 'l1', organizationId: TEST_ORG.id, name: 'Garage' }]);
  await storage.setItems(items);
}

describe('Items actions', () => {
  beforeEach(async () => {
    await seedItems([makeItem(), makeItem({ id: 'b', name: 'Table Saw', brand: 'DeWalt' })]);
  });

  describe('archiving', () => {
    it('archives an item rather than destroying it', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /archive cordless drill/i }));

      await waitFor(async () => {
        const item = (await storage.getItems()).find((i) => i.id === 'a');
        expect(item?.isArchived).toBe(true);
      });
    });

    it('keeps the archived item in storage', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /archive cordless drill/i }));

      await waitFor(async () => {
        expect(await storage.getItems()).toHaveLength(2);
      });
    });

    it('takes an archived item off the active list', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /archive cordless drill/i }));

      await waitFor(() => {
        expect(screen.queryByText('Cordless Drill')).not.toBeInTheDocument();
      });
    });

    it('restores an archived item', async () => {
      await seedItems([makeItem({ isArchived: true })]);
      const user = userEvent.setup();
      renderPage(<Items />);

      await user.click(await screen.findByRole('tab', { name: /archived/i }));
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /restore cordless drill/i }));

      await waitFor(async () => {
        const item = (await storage.getItems()).find((i) => i.id === 'a');
        expect(item?.isArchived).toBe(false);
      });
    });
  });

  describe('deleting', () => {
    function renderWithToasts() {
      return renderPage(
        <>
          <Items />
          <Toaster />
        </>
      );
    }

    it('hides the item at once but keeps it in storage while Undo is offered', async () => {
      const user = userEvent.setup();
      renderWithToasts();
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /delete cordless drill/i }));

      expect(await screen.findByText('Cordless Drill deleted')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^undo$/i })).toBeInTheDocument();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /delete cordless drill/i })).toBeNull();
      expect(await storage.getItems()).toHaveLength(2);
    });

    it('deletes for good on leaving the page', async () => {
      const user = userEvent.setup();
      const { unmount } = renderWithToasts();
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /delete cordless drill/i }));
      await screen.findByText('Cordless Drill deleted');
      unmount();

      await waitFor(async () => {
        const items = await storage.getItems();
        expect(items).toHaveLength(1);
        expect(items[0]?.id).toBe('b');
      });
    });

    it('brings the item back on Undo and never deletes it', async () => {
      const user = userEvent.setup();
      const { unmount } = renderWithToasts();
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /delete cordless drill/i }));
      await user.click(await screen.findByRole('button', { name: /^undo$/i }));

      expect(await screen.findByRole('button', { name: /delete cordless drill/i })).toBeVisible();
      unmount();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(await storage.getItems()).toHaveLength(2);
    });
  });

  describe('selecting one item at a time', () => {
    it('selects a single item', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('checkbox', { name: /select cordless drill/i }));

      expect(await screen.findByRole('button', { name: /edit 1 items/i })).toBeInTheDocument();
    });

    it('unselects it again', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      const box = screen.getByRole('checkbox', { name: /select cordless drill/i });
      await user.click(box);
      await screen.findByRole('button', { name: /edit 1 items/i });

      await user.click(box);

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /edit \d+ items/i })).not.toBeInTheDocument();
      });
    });

    it('counts each item selected', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('checkbox', { name: /select cordless drill/i }));
      await user.click(screen.getByRole('checkbox', { name: /select table saw/i }));

      expect(await screen.findByRole('button', { name: /edit 2 items/i })).toBeInTheDocument();
    });
  });

  describe('exporting', () => {
    beforeEach(() => {
      vi.mocked(downloadCsv).mockClear();
    });

    it('exports the visible items', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /^export$/i }));

      expect(downloadCsv).toHaveBeenCalled();
    });

    it('names the file after the property', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.click(screen.getByRole('button', { name: /^export$/i }));

      const filename = vi.mocked(downloadCsv).mock.calls[0]?.[0];
      expect(filename).toMatch(/Test Workshop.*items.*\.csv$/);
    });

    it('exports only what the search left on screen', async () => {
      const user = userEvent.setup();
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');

      await user.type(screen.getByPlaceholderText(/search items/i), 'Table');
      await waitFor(() => expect(screen.queryByText('Cordless Drill')).not.toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: /^export$/i }));

      // The file holds the one row still showing, not everything in storage.
      const rows = csvToRecords(vi.mocked(downloadCsv).mock.calls[0]?.[1] ?? '');
      expect(rows).toHaveLength(1);
      expect(rows[0]?.Name).toBe('Table Saw');
    });
  });

  describe('importing', () => {
    async function openImport() {
      const user = userEvent.setup({ applyAccept: false });
      renderPage(<Items />);
      await screen.findByText('Cordless Drill');
      await user.click(screen.getByRole('button', { name: /^import$/i }));
      const dialog = await screen.findByRole('dialog');
      const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
      return { user, dialog, input };
    }

    it('accepts CSV files in the picker', async () => {
      const { input } = await openImport();

      expect(input.accept).toBe('.csv,text/csv');
    });

    it('adds the rows of a CSV, creating missing categories and locations', async () => {
      const { user, input } = await openImport();
      const csv =
        '﻿Name,Category,Location,Brand,Quantity,Purchase Price\r\n' +
        '"Mitre Saw, 10""",Power Tools,Shed,Makita,2,399.99\r\n';

      await user.upload(input, new File([csv], 'items.csv', { type: 'text/csv' }));

      await waitFor(async () => {
        const saw = (await storage.getItems()).find((i) => i.name === 'Mitre Saw, 10"');
        expect(saw).toMatchObject({ brand: 'Makita', quantity: 2, purchasePrice: 399.99 });
      });
      const locations = await storage.getLocations();
      expect(locations.map((l) => l.name)).toContain('Shed');
      const categories = await storage.getCategories();
      expect(categories.filter((c) => c.name === 'Power Tools')).toHaveLength(1);
    });

    it('asks for CSV when given an Excel workbook', async () => {
      const { user, input } = await openImport();
      const before = (await storage.getItems()).length;

      // No Toaster is mounted in page tests, so read the toast store directly.
      const toasts = renderHook(() => useToast());

      await user.upload(input, new File(['PK'], 'items.xlsx'));

      await waitFor(() =>
        expect(toasts.result.current.toasts.map((t) => t.title)).toContain('Save it as CSV first')
      );
      expect(await storage.getItems()).toHaveLength(before);
    });
  });
});

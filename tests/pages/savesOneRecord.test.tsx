import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, seed, TEST_ORG } from '../helpers/renderPage';
import { getStorageProvider, storage } from '@/lib/storage';
import { useToast } from '@/hooks/use-toast';
import ItemForm from '@/pages/ItemForm';
import Items from '@/pages/Items';
import type { Item, Photo } from '@/types';
import type { ConfirmedReceiptData } from '@/components/receipts/ReceiptReviewTable';

// Reading a receipt is OCR; these stand in for the two dialogs and hand over a fixed result.
vi.mock('@/components/receipts/ReceiptUploadDialog', () => ({
  ReceiptUploadDialog: ({ onParsed }: { onParsed: (r: never, f: File) => void }) => (
    <button onClick={() => onParsed({} as never, new File(['x'], 'r.png', { type: 'image/png' }))}>
      parse receipt
    </button>
  ),
}));
vi.mock('@/components/receipts/ReceiptReviewTable', () => ({
  ReceiptReviewTable: ({ onConfirm }: { onConfirm: (data: ConfirmedReceiptData) => void }) => (
    <button
      onClick={() =>
        onConfirm({
          storeName: 'Tool Barn',
          purchaseDate: '2026-01-02',
          items: ['Vise', 'Clamp', 'File'].map((description) => ({
            description,
            quantity: 1,
            unitPrice: 5,
          })),
        } as never)
      }
    >
      confirm receipt
    </button>
  ),
}));

/**
 * Screens save the record that changed, never the whole list. Saving the list
 * undoes other people's work, and in server mode it once wiped every item's history.
 */

const PNG = 'data:image/png;base64,AAAA';

const makeItem = (overrides: Partial<Item> = {}): Item => ({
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
});

const photo = (id: string, itemId = 'a'): Photo => ({
  id,
  itemId,
  fileUrl: PNG,
  takenAt: '2024-01-01T00:00:00.000Z',
});

const spyOnReplace = () => vi.spyOn(getStorageProvider(), 'replaceCollection');
let replace: ReturnType<typeof spyOnReplace>;

beforeEach(async () => {
  await seed();
  await storage.setItems([makeItem(), makeItem({ id: 'b', name: 'Table Saw' })]);
  await storage.setPhotos([photo('p1'), photo('p2'), photo('other', 'b')]);
  replace = spyOnReplace();
});

afterEach(() => {
  expect(replace).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

const photoIds = async () => (await storage.getPhotos()).map((p) => p.id);
const toasts = () => renderHook(() => useToast()).result.current.toasts;

async function openEditForm() {
  renderPage(<ItemForm />, { route: '/items/a/edit', path: '/items/:id/edit' });
  await waitFor(() => expect(screen.getByLabelText(/^name/i)).toHaveValue('Cordless Drill'));
  await waitFor(() => expect(screen.getAllByAltText(/^Item \d$/)).toHaveLength(2));
  return userEvent.setup();
}

async function pickPhoto(user: ReturnType<typeof userEvent.setup>) {
  const input = document.querySelector<HTMLInputElement>('input[type=file][multiple]')!;
  const before = screen.queryAllByAltText(/^Item \d$/).length;
  await user.upload(input, new File(['x'], 'new.png', { type: 'image/png' }));
  await waitFor(() => expect(screen.getAllByAltText(/^Item \d$/)).toHaveLength(before + 1));
}

describe('editing an item', () => {
  it('sends only the fields that changed, and leaves the photos alone', async () => {
    const update = vi.spyOn(getStorageProvider(), 'updateItem');
    const user = await openEditForm();

    await user.clear(screen.getByLabelText(/^brand/i));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('a', { brand: '' }));
    expect(await photoIds()).toEqual(['p1', 'p2', 'other']);
  });

  it('adds one photo and removes one, keeping the rest', async () => {
    const user = await openEditForm();

    await pickPhoto(user);
    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(async () => expect(await photoIds()).not.toContain('p1'));
    const photos = await storage.getPhotos();
    expect(photos).toHaveLength(3);
    expect(photos.map((p) => p.id)).toEqual(expect.arrayContaining(['p2', 'other']));
  });

  it('keeps the saved photos when a new one is refused, and says so', async () => {
    vi.spyOn(getStorageProvider(), 'createPhoto').mockRejectedValue(new Error('Too large.'));
    const user = await openEditForm();

    await pickPhoto(user);
    await user.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(toasts()[0]?.title).toBe('Not everything was saved'));
    expect(toasts()[0]?.description).toContain('Too large.');
    expect(await photoIds()).toEqual(['p1', 'p2', 'other']);
    expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled();
  });
});

describe('saving again after a photo failed', () => {
  it('sends a field that was changed back', async () => {
    vi.spyOn(getStorageProvider(), 'createPhoto').mockRejectedValueOnce(new Error('Offline.'));
    const user = await openEditForm();
    const name = screen.getByLabelText(/^name/i);
    await pickPhoto(user);
    await user.type(name, ' X');
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(async () => expect((await storage.getItem('a'))?.name).toBe('Cordless Drill X'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled()
    );

    await user.clear(name);
    await user.type(name, 'Cordless Drill');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(async () => expect((await storage.getItem('a'))?.name).toBe('Cordless Drill'));
  });
});

describe('adding photos', () => {
  it('holds saving until every photo is ready', async () => {
    let finish: () => void = () => {};
    vi.stubGlobal('createImageBitmap', () => new Promise((_, reject) => (finish = () => reject())));
    const user = await openEditForm();
    const input = document.querySelector<HTMLInputElement>('input[type=file][multiple]')!;

    await user.upload(input, new File(['x'], 'slow.png', { type: 'image/png' }));
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled();

    finish();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled()
    );
    expect(screen.getAllByAltText(/^Item \d$/)).toHaveLength(3);
    vi.unstubAllGlobals();
  });
});

describe('bulk edit', () => {
  it('updates the rest and says how many failed', async () => {
    await storage.createCategory({ organizationId: TEST_ORG.id, name: 'Shop' });
    const provider = getStorageProvider();
    const update = provider.updateItem.bind(provider);
    vi.spyOn(provider, 'updateItem').mockImplementation(async (id, changes) => {
      if (id === 'a') throw new Error('That record does not exist.');
      return update(id, changes);
    });
    const user = userEvent.setup();
    renderPage(<Items />);
    await screen.findByText('Cordless Drill');
    await user.click(screen.getByRole('button', { name: /select all/i }));
    await user.click(screen.getByRole('button', { name: /edit 2 items/i }));

    const dialog = await screen.findByRole('dialog');
    within(dialog).getAllByRole('combobox')[0]!.focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('option', { name: 'Shop' }));
    await user.click(within(dialog).getByRole('button', { name: /update|apply|save/i }));

    await waitFor(() => expect(toasts()[0]?.title).toBe('Some items were not updated'));
    expect(toasts()[0]?.description).toBe('Updated category for 1 items; 1 could not be saved');
    expect((await storage.getItem('b'))?.categoryId).toBeTruthy();
  });
});

describe('importing a receipt', () => {
  async function confirmReceipt() {
    const user = userEvent.setup();
    renderPage(<Items />);
    await screen.findByText('Cordless Drill');
    await user.click(screen.getByText('parse receipt'));
    await user.click(await screen.findByText('confirm receipt'));
  }

  it('saves the receipt and its items', async () => {
    await confirmReceipt();
    await waitFor(async () => expect(await storage.getItems()).toHaveLength(5));
    expect(await storage.getDocuments()).toMatchObject([{ fileName: 'r.png', type: 'RECEIPT' }]);
    expect((await storage.getItems())[2]).toMatchObject({
      name: 'Vise',
      purchaseLocation: 'STORE',
    });
  });

  it('closes and says how many were saved when one is refused', async () => {
    const provider = getStorageProvider();
    const create = provider.createItem.bind(provider);
    vi.spyOn(provider, 'createItem').mockImplementation(async (item) => {
      if (item.name === 'Clamp') throw new Error('Offline.');
      return create(item);
    });

    await confirmReceipt();

    await waitFor(() => expect(toasts()[0]?.title).toBe('Receipt not fully imported'));
    expect(toasts()[0]?.description).toContain('Saved 1 of 3');
    expect(screen.queryByText('confirm receipt')).not.toBeInTheDocument();
  });
});

describe('creating an item', () => {
  it('does not make a second item when a failed photo is retried', async () => {
    vi.spyOn(getStorageProvider(), 'createPhoto').mockRejectedValueOnce(new Error('Offline.'));
    const user = userEvent.setup();
    renderPage(<ItemForm />, { route: '/items/new', path: '/items/new' });
    await user.type(await screen.findByLabelText(/^name/i), 'Router');
    await pickPhoto(user);

    await user.click(screen.getByRole('button', { name: /create item/i }));
    await waitFor(() => expect(toasts()[0]?.description).toContain('Offline.'));
    await waitFor(() => expect(screen.getByRole('button', { name: /create item/i })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: /create item/i }));

    await waitFor(async () => expect(await storage.getPhotos()).toHaveLength(4));
    const routers = (await storage.getItems()).filter((i) => i.name === 'Router');
    expect(routers).toHaveLength(1);
    expect((await storage.getPhotos()).at(-1)?.itemId).toBe(routers[0]?.id);
  });
});

describe('importing a CSV', () => {
  async function importCsv(text: string) {
    const user = userEvent.setup();
    renderPage(<Items />);
    await screen.findByText('Cordless Drill');
    await user.click(screen.getByRole('button', { name: /import/i }));
    await screen.findByRole('dialog');
    await user.upload(
      document.querySelector<HTMLInputElement>('input[type=file][accept*="csv"]')!,
      new File([text], 'items.csv', { type: 'text/csv' })
    );
  }

  it('creates each named category once and links the items to it', async () => {
    await importCsv('Name,Category,Location\nLathe,Shop,Bay 1\nMill,shop,Bay 1\n');

    await waitFor(async () => expect(await storage.getItems()).toHaveLength(4));
    const categories = await storage.getCategories();
    const locations = await storage.getLocations();
    expect(categories.filter((c) => c.name === 'Shop')).toHaveLength(1);
    expect(locations.filter((l) => l.name === 'Bay 1')).toHaveLength(1);
    const added = (await storage.getItems()).slice(2);
    expect(new Set(added.map((i) => i.categoryId))).toEqual(
      new Set([categories.find((c) => c.name === 'Shop')?.id])
    );
  });

  it('says how far it got when a row is refused', async () => {
    const provider = getStorageProvider();
    const create = provider.createItem.bind(provider);
    vi.spyOn(provider, 'createItem').mockImplementation(async (item) => {
      if (item.name === 'Bad') throw new Error('That record is not valid.');
      return create(item);
    });

    await importCsv('Name\nLathe\nBad\nMill\n');

    await waitFor(() => expect(toasts()[0]?.title).toBe('Import stopped part-way'));
    expect(toasts()[0]?.description).toContain('Fix row 2');
    expect((await storage.getItems()).map((i) => i.name)).toEqual([
      'Cordless Drill',
      'Table Saw',
      'Lathe',
    ]);
  });
});

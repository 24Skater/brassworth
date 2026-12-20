import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { screen, waitFor, act, renderHook, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, seed, TEST_ORG } from '../helpers/renderPage';
import Settings from '@/pages/Settings';
import { storage } from '@/lib/storage';
import { csvToRecords, downloadCsv } from '@/lib/csv';

// The CSV export hands off to a writer that saves a file, which jsdom cannot do.
vi.mock('@/lib/csv', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/csv')>();
  return { ...actual, downloadCsv: vi.fn() };
});
import { useToast, toast, reducer } from '@/hooks/use-toast';

describe('Settings', () => {
  beforeEach(async () => {
    await seed();
  });

  it('opens on the users tab', async () => {
    renderPage(<Settings />);

    expect(await screen.findByRole('tab', { name: /users/i })).toBeInTheDocument();
  });

  it('offers every section', async () => {
    renderPage(<Settings />);

    for (const name of [/users/i, /organization/i, /data/i, /account/i, /appearance/i]) {
      expect(await screen.findByRole('tab', { name })).toBeInTheDocument();
    }
  });

  it('lets a non-admin in for Appearance only', async () => {
    localStorage.setItem(
      'brassworth_user_roles',
      JSON.stringify([
        { id: 'role-1', userId: 'test-user', organizationId: TEST_ORG.id, role: 'VIEWER' },
      ])
    );
    renderPage(<Settings />);

    expect(await screen.findByRole('tab', { name: /appearance/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('button', { name: /reset to default/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /account/i })).toBeInTheDocument();
    for (const name of [/users/i, /organization/i, /data/i]) {
      expect(screen.queryByRole('tab', { name })).not.toBeInTheDocument();
    }
  });

  it('shows the property details on the organization tab', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /organization/i }));

    const nameField = await screen.findByLabelText(/organization name/i);
    expect(nameField).toHaveValue(TEST_ORG.name);
  });

  it('renames the property', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /organization/i }));
    const nameField = await screen.findByLabelText(/organization name/i);

    await user.clear(nameField);
    await user.type(nameField, 'Renamed Workshop');

    expect(nameField).toHaveValue('Renamed Workshop');
  });

  it('offers a backup on the data tab', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));

    await waitFor(() => {
      expect(document.body.textContent).toMatch(/backup|export|restore/i);
    });
  });

  it('names the restore control, so it is reachable without a mouse', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));

    expect(await screen.findByLabelText(/choose a backup file to restore/i)).toBeInTheDocument();
  });

  it('shows who is signed in, their role, and a way to sign out', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /account/i }));

    expect(await screen.findByText('tester@example.com')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
  });

  it('renames you from the account tab', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);
    await user.click(await screen.findByRole('tab', { name: /account/i }));

    const name = await screen.findByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Renamed Tester');
    await user.click(screen.getByRole('button', { name: /save name/i }));

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('brassworth_user') ?? '{}').name).toBe(
        'Renamed Tester'
      );
    });
  });

  it('needs your password before it will delete your account', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);
    await user.click(await screen.findByRole('tab', { name: /account/i }));

    await user.click(await screen.findByRole('button', { name: /^delete account$/i }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: /delete my account/i });
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText(/stay in this browser/i)).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Current password'), 'not the password');
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    // The seeded account has no real hash, so the password is refused and the account stays.
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('brassworth_all_users') ?? '[]')).toHaveLength(1)
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('will not submit a password change whose confirmation does not match', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);
    await user.click(await screen.findByRole('tab', { name: /account/i }));

    await user.type(await screen.findByLabelText('Current password'), 'whatever');
    await user.type(screen.getByLabelText('New password'), 'a long new passphrase');
    await user.type(screen.getByLabelText('Confirm new password'), 'a different one');

    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /change password/i })).toBeDisabled();
  });

  it('saves the property currency without touching its type', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);
    await user.click(await screen.findByRole('tab', { name: /organization/i }));

    await user.click(screen.getByRole('combobox', { name: /currency/i }));
    await user.type(screen.getByPlaceholderText(/search currencies/i), 'EUR');
    await user.click(await screen.findByRole('option', { name: 'EUR' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(async () => {
      const [org] = await storage.getOrganizations();
      expect(org?.currency).toBe('EUR');
    });
    expect((await storage.getOrganizations())[0]?.type).toBe(TEST_ORG.type);
  });

  it('lists the people on the property', async () => {
    renderPage(<Settings />);

    await waitFor(() => {
      expect(document.body.textContent).toMatch(/tester@example\.com|tester/i);
    });
  });

  it('renders when no property is selected', async () => {
    await seed({ withoutOrg: true });

    expect(() => renderPage(<Settings />)).not.toThrow();
  });

  it('saves a renamed property', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /organization/i }));
    const field = await screen.findByLabelText(/organization name/i);
    await user.clear(field);
    await user.type(field, 'Renamed Workshop');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(async () => {
      expect((await storage.getOrganizations())[0]?.name).toBe('Renamed Workshop');
    });
  });

  it('keeps the property id when renaming, so nothing is orphaned', async () => {
    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /organization/i }));
    const field = await screen.findByLabelText(/organization name/i);
    await user.clear(field);
    await user.type(field, 'Renamed Workshop');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(async () => {
      expect((await storage.getOrganizations())[0]?.id).toBe(TEST_ORG.id);
    });
  });

  it('downloads a backup', async () => {
    const createObjectURL = vi.fn(() => 'blob:backup');
    globalThis.URL.createObjectURL = createObjectURL;
    globalThis.URL.revokeObjectURL = vi.fn();

    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));
    await user.click(await screen.findByRole('button', { name: /download backup/i }));

    await waitFor(() => {
      expect(createObjectURL).toHaveBeenCalled();
    });
  });

  it('exports the inventory to a spreadsheet', async () => {
    await storage.setItems([
      {
        id: 'i1',
        organizationId: TEST_ORG.id,
        name: 'Cordless Drill',
        condition: 'GOOD',
        quantity: 1,
        isArchived: false,
        tags: [],
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z',
      },
    ]);

    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));
    await user.click(await screen.findByRole('button', { name: /export to csv/i }));

    // One file per table: items, locations, categories.
    await waitFor(() => {
      expect(downloadCsv).toHaveBeenCalledTimes(3);
    });
    const [itemsFile, itemsCsv] = vi.mocked(downloadCsv).mock.calls[0] ?? [];
    expect(itemsFile).toMatch(/items.*\.csv$/);
    expect(csvToRecords(itemsCsv ?? '')[0]?.Name).toBe('Cordless Drill');
    expect(vi.mocked(downloadCsv).mock.calls[1]?.[0]).toMatch(/locations.*\.csv$/);
    expect(vi.mocked(downloadCsv).mock.calls[2]?.[0]).toMatch(/categories.*\.csv$/);
  });

  it('clears nothing when the confirmation is declined', async () => {
    await storage.setLocations([{ id: 'l1', organizationId: TEST_ORG.id, name: 'Garage' }]);
    // This page guards with the native confirm(), which jsdom does not implement.
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));
    await user.click(await screen.findByRole('button', { name: /clear all data/i }));

    expect(confirmSpy).toHaveBeenCalled();
    expect(await storage.getLocations()).toHaveLength(1);
  });

  it('clears this property’s data once confirmed', async () => {
    await storage.setLocations([{ id: 'l1', organizationId: TEST_ORG.id, name: 'Garage' }]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));
    await user.click(await screen.findByRole('button', { name: /clear all data/i }));

    await waitFor(async () => {
      expect(await storage.getLocations()).toHaveLength(0);
    });
  });

  it('leaves another property’s data alone when clearing', async () => {
    await storage.setLocations([
      { id: 'l1', organizationId: TEST_ORG.id, name: 'Mine' },
      { id: 'l2', organizationId: 'somewhere-else', name: 'Theirs' },
    ]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const user = userEvent.setup();
    renderPage(<Settings />);

    await user.click(await screen.findByRole('tab', { name: /data/i }));
    await user.click(await screen.findByRole('button', { name: /clear all data/i }));

    await waitFor(async () => {
      const left = await storage.getLocations();
      expect(left).toHaveLength(1);
      expect(left[0]?.id).toBe('l2');
    });
  });
});

describe('use-toast', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a toast that was raised', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toast({ title: 'Saved' });
    });

    expect(result.current.toasts[0]?.title).toBe('Saved');
  });

  it('dismisses a toast by id', () => {
    const { result } = renderHook(() => useToast());

    let id = '';
    act(() => {
      id = toast({ title: 'Saved' }).id;
    });

    act(() => {
      result.current.dismiss(id);
    });

    expect(result.current.toasts[0]?.open).toBe(false);
  });

  it('dismisses every toast at once', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      toast({ title: 'One' });
    });

    act(() => {
      result.current.dismiss();
    });

    expect(result.current.toasts.every((t) => t.open === false)).toBe(true);
  });

  it('updates a toast already on screen', () => {
    const { result } = renderHook(() => useToast());

    let handle: { id: string; update: (props: { id: string; title: string }) => void };
    act(() => {
      handle = toast({ title: 'Working' }) as typeof handle;
    });

    act(() => {
      handle.update({ id: handle.id, title: 'Done' });
    });

    expect(result.current.toasts[0]?.title).toBe('Done');
  });

  describe('reducer', () => {
    it('adds a toast', () => {
      const state = reducer({ toasts: [] }, { type: 'ADD_TOAST', toast: { id: '1', open: true } });

      expect(state.toasts).toHaveLength(1);
    });

    it('keeps only the newest toast, so they do not stack up', () => {
      let state = reducer({ toasts: [] }, { type: 'ADD_TOAST', toast: { id: '1', open: true } });
      state = reducer(state, { type: 'ADD_TOAST', toast: { id: '2', open: true } });

      expect(state.toasts).toHaveLength(1);
      expect(state.toasts[0]?.id).toBe('2');
    });

    it('updates a toast in place', () => {
      const state = reducer(
        { toasts: [{ id: '1', open: true, title: 'Before' }] },
        { type: 'UPDATE_TOAST', toast: { id: '1', title: 'After' } }
      );

      expect(state.toasts[0]?.title).toBe('After');
    });

    it('closes a toast rather than removing it, so it can animate out', () => {
      const state = reducer(
        { toasts: [{ id: '1', open: true }] },
        { type: 'DISMISS_TOAST', toastId: '1' }
      );

      expect(state.toasts).toHaveLength(1);
      expect(state.toasts[0]?.open).toBe(false);
    });

    it('removes a toast', () => {
      const state = reducer(
        { toasts: [{ id: '1', open: false }] },
        { type: 'REMOVE_TOAST', toastId: '1' }
      );

      expect(state.toasts).toHaveLength(0);
    });

    it('removes every toast when given no id', () => {
      const state = reducer(
        { toasts: [{ id: '1', open: false }] },
        { type: 'REMOVE_TOAST', toastId: undefined }
      );

      expect(state.toasts).toHaveLength(0);
    });
  });
});

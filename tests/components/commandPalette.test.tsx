import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderPage, seed, TEST_ORG, TEST_USER } from '../helpers/renderPage';
import { CommandPalette, isEditable, matchItems } from '@/components/CommandPalette';
import { storage } from '@/lib/storage';
import type { Item } from '@/types';

const item = (id: string, fields: Partial<Item>): Item =>
  ({
    id,
    organizationId: TEST_ORG.id,
    name: `Item ${id}`,
    isArchived: false,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...fields,
  }) as Item;

async function renderShell() {
  renderPage(
    <>
      <CommandPalette />
      <Routes>
        <Route path="/dashboard" element={<input aria-label="Notes" />} />
        <Route path="/items/:id" element={<p>Item page</p>} />
        <Route path="/labels" element={<p>Labels page</p>} />
      </Routes>
    </>,
    { route: '/dashboard' }
  );
  // Let the initial session check sign the seeded user in, so the shortcuts are bound.
  await waitFor(() => expect(screen.getByLabelText('Notes')).toBeInTheDocument());
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('matchItems', () => {
  it('matches name, brand, model and serial, and caps the results', () => {
    const items = [
      item('a', { name: 'Drill', brand: 'Makita' }),
      item('b', { name: 'Saw', model: 'XT-9' }),
      item('c', { name: 'Ladder', serialNumber: 'SN-123' }),
      ...Array.from({ length: 20 }, (_, i) => item(`m${i}`, { name: `Makita thing ${i}` })),
    ];

    expect(matchItems(items, 'xt-9').map((i) => i.id)).toEqual(['b']);
    expect(matchItems(items, 'sn-1').map((i) => i.id)).toEqual(['c']);
    expect(matchItems(items, 'makita')).toHaveLength(8);
    expect(matchItems(items, '  ')).toEqual([]);
  });
});

describe('isEditable', () => {
  it('treats fields and contenteditable as typing targets', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    document.body.append(div);
    expect(isEditable(document.createElement('input'))).toBe(true);
    expect(isEditable(document.createElement('textarea'))).toBe(true);
    expect(isEditable(document.createElement('select'))).toBe(true);
    expect(isEditable(document.createElement('button'))).toBe(false);
    div.remove();
  });
});

describe('CommandPalette', () => {
  beforeEach(async () => {
    await seed();
    await storage.setItems([
      item('drill', { name: 'Cordless drill', brand: 'Makita' }),
      item('other', { name: 'Cordless drill', organizationId: 'someone-else' }),
    ]);
  });

  it('opens with Ctrl+K, finds an item on this property and opens it', async () => {
    const user = userEvent.setup();
    await renderShell();

    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox', { name: 'Search and commands' });
    await user.type(input, 'makita');

    const results = await screen.findAllByRole('option', { name: /cordless drill/i });
    expect(results).toHaveLength(1);
    await user.click(results[0]);

    expect(await screen.findByText('Item page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens with "/", lists pages and actions, and runs one', async () => {
    const user = userEvent.setup();
    await renderShell();

    await user.keyboard('/');
    expect(await screen.findByRole('option', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Switch property' })).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'New item' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sign out' })).toBeInTheDocument();

    await user.click(screen.getByRole('option', { name: 'Print labels' }));
    expect(await screen.findByText('Labels page')).toBeInTheDocument();
  });

  it('hides New item from someone who cannot add items', async () => {
    localStorage.setItem(
      'brassworth_user_roles',
      JSON.stringify([
        { id: 'role-1', userId: TEST_USER.id, organizationId: TEST_ORG.id, role: 'VIEWER' },
      ])
    );
    const user = userEvent.setup();
    await renderShell();

    await user.keyboard('/');
    expect(await screen.findByRole('option', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'New item' })).not.toBeInTheDocument();
  });

  it('shows the shortcuts list with "?"', async () => {
    const user = userEvent.setup();
    await renderShell();

    await user.keyboard('?');
    expect(await screen.findByRole('heading', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    expect(screen.getByText('Show these keyboard shortcuts')).toBeInTheDocument();
  });

  it('stays out of the way while typing in a field', async () => {
    const user = userEvent.setup();
    await renderShell();

    await user.type(screen.getByLabelText('Notes'), '/?');
    await user.keyboard('{Control>}k{/Control}');

    expect(screen.getByLabelText('Notes')).toHaveValue('/?');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders nothing for someone signed out', async () => {
    await seed({ signedOut: true });
    const user = userEvent.setup();
    await renderShell();

    await user.keyboard('/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

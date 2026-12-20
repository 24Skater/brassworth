import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Report from '@/pages/Report';
import { storage } from '@/lib/storage';
import { renderPage, seed, TEST_ORG } from '../helpers/renderPage';

async function seedItem(name: string, isArchived = false) {
  return storage.createItem({
    organizationId: TEST_ORG.id,
    name,
    serialNumber: `SN-${name}`,
    purchasePrice: 120,
    condition: 'GOOD',
    quantity: 1,
    isArchived,
    tags: [],
  });
}

describe('Report', () => {
  beforeEach(async () => {
    await seed();
  });

  it('lists held items in a captioned table under their location', async () => {
    await seedItem('Cordless Drill');

    renderPage(<Report />, { route: '/report' });

    expect(await screen.findByText('Cordless Drill')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /no location · 1 item/i })).toBeInTheDocument();
    expect(screen.getByText('SN-Cordless Drill')).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Subtotal' })).toBeInTheDocument();
    expect(screen.getByText(`${TEST_ORG.name} · generated`, { exact: false })).toBeInTheDocument();
  });

  it('leaves archived items out until asked for', async () => {
    await seedItem('Cordless Drill');
    await seedItem('Old Sander', true);

    renderPage(<Report />, { route: '/report' });

    await screen.findByText('Cordless Drill');
    expect(screen.queryByText('Old Sander')).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText(/include archived, sold and lost/i));

    expect(await screen.findByText('Old Sander')).toBeInTheDocument();
  });

  it('prints through the browser', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage(<Report />, { route: '/report' });

    await userEvent.click(await screen.findByRole('button', { name: /print or save as pdf/i }));

    expect(print).toHaveBeenCalled();
    print.mockRestore();
  });

  it('says what to do when there are no items yet', async () => {
    renderPage(<Report />, { route: '/report' });

    expect(await screen.findByText(/nothing to report yet/i)).toBeInTheDocument();
  });
});

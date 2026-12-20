import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { renderPage, seed } from '../helpers/renderPage';
import { RouteEffects, titleFor } from '@/components/RouteEffects';
import { AppFooter } from '@/components/AppFooter';
import { SkipLink } from '@/components/common/SkipLink';
import { ApiStorageProvider, SESSION_EXPIRED_EVENT } from '@/lib/storage/providers/apiProvider';
import Privacy from '@/pages/Privacy';
import { PasswordChangeGate } from '@/components/auth/PasswordChangeGate';

describe('page titles', () => {
  it('names each page, and falls back to the app name', () => {
    expect(titleFor('/items')).toBe('Items · Brassworth');
    expect(titleFor('/items/new')).toBe('New item · Brassworth');
    expect(titleFor('/report')).toBe('Inventory report · Brassworth');
    expect(titleFor('/items/abc/edit')).toBe('Edit item · Brassworth');
    expect(titleFor('/privacy')).toBe('Privacy & data · Brassworth');
    expect(titleFor('/')).toBe('Brassworth');
    expect(titleFor('/nowhere')).toBe('Brassworth');
  });

  it('sets the document title from the route', async () => {
    await seed();
    renderPage(<RouteEffects />, { route: '/settings' });
    await waitFor(() => expect(document.title).toBe('Settings · Brassworth'));
  });
});

describe('session expiry', () => {
  afterEach(() => vi.restoreAllMocks());

  it('says so and sends you to sign in when the server answers 401', async () => {
    await seed();
    const toastError = vi.spyOn(toast, 'error');
    renderPage(
      <>
        <RouteEffects />
        <Routes>
          <Route path="/items" element={<p>Items page</p>} />
          <Route path="/auth" element={<p>Sign in page</p>} />
        </Routes>
      </>,
      { route: '/items' }
    );
    await screen.findByText('Items page');
    // Let the initial session check sign the seeded user in first.
    await new Promise((resolve) => setTimeout(resolve, 0));

    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));

    expect(await screen.findByText('Sign in page')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith(
      'Your session has ended. Please sign in again.',
      expect.anything()
    );
  });

  it('is raised by the API client on a 401, but not by the signed-in check', async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    const api = new ApiStorageProvider({
      fetchImpl: async () => new Response(JSON.stringify({ error: 'Sign in' }), { status: 401 }),
    });

    expect(await api.getUser()).toBeNull();
    expect(listener).not.toHaveBeenCalled();

    await expect(api.getOrganizations()).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });
});

describe('SkipLink', () => {
  it('moves focus to the page’s main content', async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <button>Menu</button>
        <main>Content</main>
      </>
    );

    await user.click(screen.getByRole('link', { name: /skip to main content/i }));

    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});

describe('AppFooter', () => {
  it('shows the version and where to go', () => {
    render(
      <MemoryRouter>
        <AppFooter />
      </MemoryRouter>
    );

    expect(screen.getByText(`Brassworth v${__APP_VERSION__}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /privacy & data/i })).toHaveAttribute(
      'href',
      '/privacy'
    );
    expect(screen.getByRole('link', { name: /report a problem/i })).toHaveAttribute(
      'href',
      'https://github.com/24Skater/brassworth/issues'
    );
  });
});

describe('Privacy page', () => {
  beforeEach(async () => {
    await seed({ signedOut: true });
  });

  it('renders for someone signed out, and names what leaves the device', async () => {
    renderPage(<Privacy />, { route: '/privacy' });

    expect(await screen.findByRole('heading', { name: /privacy & data/i })).toBeInTheDocument();
    expect(screen.getByText(/cdn\.jsdelivr\.net/)).toBeInTheDocument();
    expect(screen.getByText(/one strictly necessary cookie/i)).toBeInTheDocument();
    expect(screen.queryByText(/gdpr|ccpa/i)).not.toBeInTheDocument();
  });
});

describe('PasswordChangeGate', () => {
  it('shows the pages to someone with their own password', async () => {
    await seed();
    renderPage(
      <PasswordChangeGate>
        <p>The dashboard</p>
      </PasswordChangeGate>
    );

    expect(await screen.findByText('The dashboard')).toBeInTheDocument();
  });

  it('puts a new-password screen in front of every page while on a temporary password', async () => {
    await seed();
    const signedIn = JSON.parse(localStorage.getItem('brassworth_user') ?? '{}');
    localStorage.setItem(
      'brassworth_user',
      JSON.stringify({ ...signedIn, mustChangePassword: true })
    );
    renderPage(
      <PasswordChangeGate>
        <p>The dashboard</p>
      </PasswordChangeGate>
    );

    expect(
      await screen.findByRole('heading', { name: /choose a new password/i })
    ).toBeInTheDocument();
    expect(screen.queryByText('The dashboard')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign out instead/i })).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SsoSignIn } from '@/components/auth/SsoSignIn';

function stubStatus(response: Promise<Response>) {
  const fetchMock = vi.fn(() => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SsoSignIn', () => {
  it('offers the provider button and a static hint when SSO is enabled', async () => {
    const fetchMock = stubStatus(json({ enabled: true, label: 'Google' }));
    render(<SsoSignIn />);

    const link = await screen.findByRole('link', { name: 'Sign in with Google' });
    expect(link).toHaveAttribute('href', '/api/auth/oidc/start');
    expect(screen.getByText(/Signed up with Google\? Use this button/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/oidc/status');
  });

  it('falls back to a generic label when the server sends none', async () => {
    stubStatus(json({ enabled: true }));
    render(<SsoSignIn />);
    expect(
      await screen.findByRole('link', { name: 'Sign in with single sign-on' })
    ).toBeInTheDocument();
  });

  it('renders nothing when SSO is not configured', async () => {
    const fetchMock = stubStatus(json({ enabled: false }));
    const { container } = render(<SsoSignIn />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the status request fails', async () => {
    const fetchMock = stubStatus(Promise.reject(new Error('offline')));
    const { container } = render(<SsoSignIn />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing on a non-OK status response', async () => {
    const fetchMock = stubStatus(json({ error: 'nope' }, 500));
    const { container } = render(<SsoSignIn />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import ResetPassword from '@/pages/ResetPassword';
import { ForgotPassword } from '@/components/auth/ForgotPassword';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const STRONG = 'Tangerine-Lighthouse-Quiver-88';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => handler(url, init));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.pathname + location.search}</output>;
}

function renderReset(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Address />
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/auth" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  toast.success.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ResetPassword', () => {
  it('explains a link without a token instead of showing the form', () => {
    renderReset('/reset-password');
    expect(screen.getByText(/missing its code/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('refuses passwords that do not match, without calling the server', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => json({ ok: true }));
    renderReset('/reset-password?token=abc');

    await user.type(screen.getByLabelText('New password'), STRONG);
    await user.type(screen.getByLabelText('Confirm new password'), `${STRONG}x`);
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    expect(screen.getByRole('alert')).toHaveTextContent('The passwords do not match.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the strength meter as the password is typed', async () => {
    const user = userEvent.setup();
    renderReset('/reset-password?token=abc');
    await user.type(screen.getByLabelText('New password'), 'abc');
    expect(screen.getByText('Password strength:')).toBeInTheDocument();
  });

  it('sends the token and password, then goes to sign-in with a toast', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => json({ ok: true }));
    renderReset('/reset-password?token=the-token');

    await user.type(screen.getByLabelText('New password'), STRONG);
    await user.type(screen.getByLabelText('Confirm new password'), STRONG);
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Password changed. Sign in with your new password.');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/auth/reset');
    expect(JSON.parse(String(init?.body))).toEqual({ token: 'the-token', password: STRONG });
  });

  it('takes the token out of the address, and still sends it', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => json({ ok: true }));
    renderReset('/reset-password?token=secret-token');

    await waitFor(() =>
      expect(screen.getByTestId('address')).toHaveTextContent(/^\/reset-password$/)
    );
    await user.type(screen.getByLabelText('New password'), STRONG);
    await user.type(screen.getByLabelText('Confirm new password'), STRONG);
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    await screen.findByText('Sign-in page');
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toMatchObject({ token: 'secret-token' });
  });

  it("shows the server's message for a spent or expired link", async () => {
    const user = userEvent.setup();
    stubFetch(() => json({ error: 'That reset link is invalid or has expired.' }, 400));
    renderReset('/reset-password?token=old');

    await user.type(screen.getByLabelText('New password'), STRONG);
    await user.type(screen.getByLabelText('Confirm new password'), STRONG);
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That reset link is invalid or has expired.'
    );
    expect(screen.getByRole('button', { name: 'Set new password' })).toBeEnabled();
  });
});

describe('ForgotPassword', () => {
  it('is absent when the server cannot email a link', async () => {
    const fetchMock = stubFetch(() => json({ signupOpen: true, passwordResetByEmail: false }));
    const { container } = render(<ForgotPassword />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('is absent when the config cannot be read', async () => {
    const fetchMock = stubFetch(() => {
      throw new TypeError('offline');
    });
    const { container } = render(<ForgotPassword />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('sends the address and shows the same message whatever the answer', async () => {
    const user = userEvent.setup();
    const message = "If an account uses that address, we've sent a link to reset its password.";
    const fetchMock = stubFetch((url) =>
      url.endsWith('/config')
        ? json({ signupOpen: true, passwordResetByEmail: true })
        : json({ ok: true, message })
    );
    render(<ForgotPassword />);

    await user.click(await screen.findByRole('button', { name: 'Forgot password?' }));
    await user.type(screen.getByLabelText('Email for the reset link'), 'me@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a reset link' }));

    expect(await screen.findByRole('status')).toHaveTextContent(message);
    const forgot = fetchMock.mock.calls.find(([url]) => url.endsWith('/forgot'));
    expect(JSON.parse(String(forgot?.[1]?.body))).toEqual({ email: 'me@example.com' });
  });

  it('shows a rate-limit refusal', async () => {
    const user = userEvent.setup();
    stubFetch((url) =>
      url.endsWith('/config')
        ? json({ signupOpen: true, passwordResetByEmail: true })
        : json({ error: 'Too many attempts. Try again in 60 minutes.' }, 429)
    );
    render(<ForgotPassword />);

    await user.click(await screen.findByRole('button', { name: 'Forgot password?' }));
    await user.type(screen.getByLabelText('Email for the reset link'), 'me@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a reset link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });
});

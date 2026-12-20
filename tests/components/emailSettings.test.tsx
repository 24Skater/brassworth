import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EmailSettings } from '@/components/settings/EmailSettings';
import { EMAIL_PRESETS } from '@/lib/email/presets';
import type { User } from '@/types';

let currentUser: User | null = null;
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: currentUser }) }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const OPERATOR: User = {
  id: 'ops',
  email: 'ops@example.com',
  name: 'Ops',
  createdAt: '2024-01-01T00:00:00.000Z',
  isOperator: true,
};

const SAVED = {
  provider: 'custom',
  host: 'mail.example.com',
  port: 2525,
  secure: false,
  username: 'relay-user',
  hasPassword: true,
  fromAddress: 'inventory@example.com',
  fromName: 'Inventory',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => handler(url, init));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  currentUser = OPERATOR;
  toast.success.mockReset();
  toast.error.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('EmailSettings', () => {
  it('renders nothing, and asks nothing, for someone known not to be an operator', () => {
    currentUser = { ...OPERATOR, isOperator: false };
    const fetchMock = stubFetch(() => json({ settings: null }));
    const { container } = render(<EmailSettings />);
    expect(container).toBeEmptyDOMElement();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stays hidden when the server refuses', async () => {
    currentUser = { ...OPERATOR, isOperator: undefined };
    const fetchMock = stubFetch(() => json({ error: 'Only the person who runs…' }, 403));
    const { container } = render(<EmailSettings />);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/admin/email', expect.anything())
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the saved settings, without the password', async () => {
    stubFetch(() => json({ settings: SAVED }));
    render(<EmailSettings />);

    expect(await screen.findByLabelText('SMTP host')).toHaveValue('mail.example.com');
    expect(screen.getByLabelText('Port')).toHaveValue(2525);
    expect(screen.getByLabelText('Username')).toHaveValue('relay-user');
    expect(screen.getByLabelText('From address')).toHaveValue('inventory@example.com');
    const password = screen.getByLabelText('Password');
    expect(password).toHaveValue('');
    expect(password).toHaveAttribute('placeholder', 'Saved — leave blank to keep');
  });

  it('fills host, port and security from a preset, with its help', async () => {
    const user = userEvent.setup();
    stubFetch(() => json({ settings: null }));
    render(<EmailSettings />);

    await user.click(await screen.findByRole('combobox', { name: 'Provider' }));
    await user.click(await screen.findByRole('option', { name: 'Gmail' }));

    expect(screen.getByLabelText('SMTP host')).toHaveValue('smtp.gmail.com');
    expect(screen.getByLabelText('Port')).toHaveValue(465);
    expect(screen.getByRole('switch')).toBeChecked();
    expect(screen.getByText(/create an app password/i)).toBeInTheDocument();
  });

  it('fills a fixed username, and clears it again for a provider without one', async () => {
    const user = userEvent.setup();
    stubFetch(() => json({ settings: null }));
    render(<EmailSettings />);

    await user.click(await screen.findByRole('combobox', { name: 'Provider' }));
    await user.click(await screen.findByRole('option', { name: 'SendGrid' }));
    expect(screen.getByLabelText('Username')).toHaveValue('apikey');
    expect(screen.getByRole('switch')).not.toBeChecked();

    await user.click(screen.getByRole('combobox', { name: 'Provider' }));
    await user.click(await screen.findByRole('option', { name: 'Brevo' }));
    expect(screen.getByLabelText('Username')).toHaveValue('');
    expect(screen.getByLabelText('SMTP host')).toHaveValue('smtp-relay.brevo.com');
  });

  it('offers no Microsoft preset and explains why', async () => {
    stubFetch(() => json({ settings: null }));
    render(<EmailSettings />);
    expect(await screen.findByText(/Microsoft has retired password sign-in/)).toBeInTheDocument();
    expect(EMAIL_PRESETS.some((preset) => /microsoft|outlook|365/i.test(preset.label))).toBe(false);
  });

  it('asks for the current password before saving, and sends a blank password to keep it', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch((_url, init) =>
      init?.method === 'PUT' ? json({ ok: true }) : json({ settings: SAVED })
    );
    render(<EmailSettings />);

    await user.click(await screen.findByRole('button', { name: 'Save email settings' }));
    await user.type(screen.getByLabelText('Current password'), 'my login password');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Email settings saved'));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({
      provider: 'custom',
      host: 'mail.example.com',
      port: 2525,
      secure: false,
      username: 'relay-user',
      password: '',
      fromAddress: 'inventory@example.com',
      fromName: 'Inventory',
      currentPassword: 'my login password',
    });
  });

  it('sends a test email after the password prompt and names the recipient', async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch((url) =>
      url.endsWith('/test')
        ? json({ ok: true, sentTo: 'ops@example.com' })
        : json({ settings: SAVED })
    );
    render(<EmailSettings />);

    await user.click(await screen.findByRole('button', { name: 'Send a test email' }));
    expect(screen.getByText(/send a test email to ops@example.com/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Current password'), 'my login password');
    await user.click(screen.getByRole('button', { name: 'Send test' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Test email sent to ops@example.com')
    );
    const test = fetchMock.mock.calls.find(([url]) => url.endsWith('/test'));
    expect(JSON.parse(String(test?.[1]?.body))).toEqual({ currentPassword: 'my login password' });
  });

  it("shows the server's message when the mail server cannot be reached", async () => {
    const user = userEvent.setup();
    const generic =
      'Could not connect to the mail server. Check the host, port and security settings.';
    stubFetch((url) =>
      url.endsWith('/test') ? json({ error: generic }, 502) : json({ settings: SAVED })
    );
    render(<EmailSettings />);

    await user.click(await screen.findByRole('button', { name: 'Send a test email' }));
    await user.type(screen.getByLabelText('Current password'), 'my login password');
    await user.click(screen.getByRole('button', { name: 'Send test' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(generic));
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
  });
});

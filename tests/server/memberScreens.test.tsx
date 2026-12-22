import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { RolesProvider } from '@/contexts/RolesContext';
import { MemberList } from '@/components/users/MemberList';
import { setAuthProvider } from '@/lib/auth';
import { enableMfa, startMfaSetup } from '@/lib/auth/mfaApi';
import { LocalStorageAuthProvider } from '@/lib/auth/providers/localStorage';
import { createInvite } from '@/lib/members/api';
import { setStorageProvider } from '@/lib/storage';
import Auth from '@/pages/Auth';
import Invite from '@/pages/Invite';
import Users from '@/pages/Users';
import type { Organization } from '@/types';
import { base32Decode, hotp, timeStep } from '../../server/auth/totp';
import { renderPage, seed, TEST_ORG } from '../helpers/renderPage';
import { createHarness, PASSWORD, signUpAndSelectOrg, type Harness } from './harness';

/** What people see on the invite and people screens when things do not go to plan. */

vi.mock('sonner', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

let h: Harness;
let orgId: string;
let clock: number;

const org = () => ({ id: orgId, name: 'Workshop', type: 'home' }) as Organization;

const open = (entry: string, element?: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <OrganizationProvider>
          <RolesProvider>
            {element}
            <Routes>
              <Route path="/list" element={<MemberList organization={org()} />} />
              <Route path="/users" element={<Users />} />
              <Route path="/invite" element={<Invite />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/dashboard" element={<p>dashboard</p>} />
              <Route path="/organizations" element={<p>properties</p>} />
            </Routes>
          </RolesProvider>
        </OrganizationProvider>
      </AuthProvider>
    </MemoryRouter>
  );

/** Answer requests whose path contains `part` with this error instead of the server. */
const failing = (part: string, error: string) =>
  vi.stubGlobal('fetch', (async (input, init) =>
    String(input).includes(part)
      ? new Response(JSON.stringify({ error }), { status: 500 })
      : h.fetch(input, init)) as typeof fetch);

beforeEach(async () => {
  vi.stubEnv('VITE_STORAGE_PROVIDER', 'api');
  clock = 1_700_000_000_000;
  h = createHarness({ now: () => clock });
  await h.ready;
  vi.stubGlobal('fetch', h.fetch);
  setAuthProvider(h.auth);
  setStorageProvider(h.storage);
  orgId = await signUpAndSelectOrg(h, 'owner@example.com');
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

afterEach(() => {
  setAuthProvider(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('making a link', () => {
  async function create(user: ReturnType<typeof userEvent.setup>, email?: string) {
    open('/list');
    await user.click(await screen.findByRole('button', { name: /invite someone/i }));
    if (email) await user.type(screen.getByLabelText(/email/i), email);
    await user.click(screen.getByRole('button', { name: /create link/i }));
  }

  it('copies it', async () => {
    const user = userEvent.setup();
    await create(user);
    const link = (await screen.findByLabelText<HTMLInputElement>('Invite link')).value;

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(await navigator.clipboard.readText()).toBe(link);
    expect(toast.success).toHaveBeenCalledWith('Link copied');
  });

  it('says how to copy it by hand when the browser refuses, as it does over plain http', async () => {
    const user = userEvent.setup();
    await create(user);
    await screen.findByLabelText('Invite link');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/select the link/i));
  });

  it('uses the public address the server gives, without a warning', async () => {
    const created = { id: 'i', token: 't', url: 'https://t.example/invite#t', emailed: true };
    vi.stubGlobal('fetch', (async (input, init) =>
      init?.method === 'POST'
        ? new Response(JSON.stringify(created))
        : h.fetch(input, init)) as typeof fetch);
    await create(userEvent.setup(), 'friend@example.com');

    expect(await screen.findByLabelText('Invite link')).toHaveValue(created.url);
    expect(screen.getByText('It was also emailed to friend@example.com.')).toBeInTheDocument();
    expect(screen.queryByText(/only opens on this computer/i)).toBeNull();
  });

  it('keeps the form open with the reason when it fails', async () => {
    failing('/invites', 'Something went wrong.');
    await create(userEvent.setup(), 'friend@example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByLabelText(/email/i)).toHaveValue('friend@example.com');
  });
});

describe('the list of people', () => {
  it('says so when it cannot be loaded', async () => {
    failing('/invites', 'The server is busy.');
    open('/list');
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/could not load.*busy/i))
    );
  });

  it('shows the reason a role change was refused, and keeps the old role', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    await h.auth.signup('sam@example.com', PASSWORD, 'Sam', token);
    await h.auth.login('owner@example.com', PASSWORD);
    const user = userEvent.setup();
    // The users page, not the bare list: the role picker needs the admin role loaded.
    open('/users');
    const select = await screen.findByRole('combobox', { name: 'Role for Sam' });
    failing('/members/', 'Not right now.');

    select.focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('option', { name: /manager/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Not right now.'));
    expect(select).toHaveTextContent(/viewer/i);
  });

  it('sends someone with no property to create one', async () => {
    await h.auth.signup('alone@example.com', PASSWORD, 'Alone');
    open('/users');
    expect(await screen.findByText('properties')).toBeInTheDocument();
  });

  it('sends someone signed out to sign in', async () => {
    await h.auth.logout();
    open('/users');
    expect(await screen.findByRole('button', { name: 'Login' })).toBeInTheDocument();
  });
});

describe('joining', () => {
  it('explains a weak password and a taken address without spending the link', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    await h.auth.logout();
    const user = userEvent.setup();
    open(`/invite#${token}`);
    const submit = () =>
      user.click(screen.getByRole('button', { name: /create account and join/i }));

    await user.type(await screen.findByLabelText('Name'), 'Sam');
    await user.type(screen.getByLabelText('Email'), 'owner@example.com');
    await user.type(screen.getByLabelText('Password'), 'password1234');
    await submit();
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'CorrectHorseBattery12!');
    await submit();
    expect(await screen.findByText(/already registered/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await submit();
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
  });

  it('lets someone switch account first', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    const user = userEvent.setup();
    open(`/invite#${token}`);
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /use another account/i }));

    expect(
      await screen.findByRole('button', { name: /create account and join/i })
    ).toBeInTheDocument();
  });

  it('comes back to the invite after two-step sign-in', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    await h.auth.signup('sam@example.com', PASSWORD, 'Sam');
    const { secret } = await startMfaSetup();
    const code = () => hotp(base32Decode(secret.replace(/\s/g, '')), timeStep(clock));
    await enableMfa(PASSWORD, code());
    clock += 30_000;
    await h.auth.logout();
    const user = userEvent.setup();
    open(`/invite#${token}`);

    await user.click(await screen.findByRole('link', { name: /already have an account/i }));
    await user.type(await screen.findByLabelText('Email'), 'sam@example.com');
    await user.type(screen.getByLabelText('Password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Login' }));
    await user.type(await screen.findByLabelText(/code/i), `${code()}{Enter}`);

    expect(await screen.findByRole('button', { name: 'Join' })).toBeInTheDocument();
  });

  it('follows a second link opened in the same tab', async () => {
    const first = await createInvite(orgId, 'VIEWER');
    const second = await createInvite(orgId, 'MANAGER');
    const user = userEvent.setup();
    open(`/invite#${first.token}`, <Link to={`/invite#${second.token}`}>other link</Link>);
    expect(await screen.findByText(/invited you as viewer/i)).toBeInTheDocument();

    await user.click(screen.getByText('other link'));

    expect(await screen.findByText(/invited you as manager/i)).toBeInTheDocument();
  });
});

describe('in local-first mode', () => {
  it('creates an account with a temporary password and lists it at once', async () => {
    vi.stubEnv('VITE_STORAGE_PROVIDER', 'localStorage');
    setAuthProvider(new LocalStorageAuthProvider());
    await seed();
    const user = userEvent.setup();
    renderPage(<MemberList organization={TEST_ORG} />);
    await user.click(await screen.findByRole('button', { name: /invite user/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email'), 'member@example.com');
    await user.type(within(dialog).getByLabelText('Name'), 'Member');
    await user.click(within(dialog).getByRole('button', { name: /invite user/i }));
    await user.click(await screen.findByRole('button', { name: 'Done' }));

    // The list used to show the change only after leaving the page.
    expect(await screen.findByText('member@example.com')).toBeInTheDocument();
  });
});

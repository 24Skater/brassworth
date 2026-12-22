import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { OrganizationProvider, useOrganization } from '@/contexts/OrganizationContext';
import { RolesProvider, useRoles } from '@/contexts/RolesContext';
import { RouteEffects } from '@/components/RouteEffects';
import { setAuthProvider } from '@/lib/auth';
import { acceptInvite, createInvite } from '@/lib/members/api';
import { setStorageProvider } from '@/lib/storage';
import { ApiError } from '@/lib/storage/providers/apiProvider';
import Auth from '@/pages/Auth';
import Invite from '@/pages/Invite';
import Users from '@/pages/Users';
import { createHarness, PASSWORD, signUpAndSelectOrg, type Harness } from './harness';

/** Inviting and joining from the browser side, against the real in-process server. */

vi.mock('sonner', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

const NEW_PASSWORD = 'CorrectHorseBattery12!';
let h: Harness;
let orgId: string;

function Dashboard() {
  const { currentOrg } = useOrganization();
  const { userRole } = useRoles();
  return (
    <p>
      dashboard {currentOrg?.name} as {userRole}
    </p>
  );
}

const open = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <OrganizationProvider>
          <RolesProvider>
            <RouteEffects />
            <Routes>
              <Route path="/users" element={<Users />} />
              <Route path="/invite" element={<Invite />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/organizations" element={<p>properties</p>} />
            </Routes>
          </RolesProvider>
        </OrganizationProvider>
      </AuthProvider>
    </MemoryRouter>
  );

beforeEach(async () => {
  vi.stubEnv('VITE_STORAGE_PROVIDER', 'api');
  h = createHarness();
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

/** Someone else joins, then the owner signs back in. */
async function addMember(email: string) {
  const { token } = await createInvite(orgId, 'VIEWER');
  await h.auth.signup(email, PASSWORD, 'Sam Friend', token);
  await h.auth.login('owner@example.com', PASSWORD);
}

describe('the users page on a server', () => {
  it('opens directly for an admin, whose role comes from the server', async () => {
    open('/users');
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument();
  });

  it('sends a viewer to the dashboard', async () => {
    await addMember('friend@example.com');
    await h.auth.login('friend@example.com', PASSWORD);
    open('/users');
    expect(await screen.findByText('dashboard Workshop as VIEWER')).toBeInTheDocument();
  });

  it('makes a link that works, lists it, and cancels it', async () => {
    const user = userEvent.setup();
    open('/users');
    await user.click(await screen.findByRole('button', { name: /invite someone/i }));
    await user.type(screen.getByLabelText(/email/i), 'friend@example.com');
    await user.click(screen.getByRole('button', { name: /create link/i }));

    const link = (await screen.findByLabelText<HTMLInputElement>('Invite link')).value;
    expect(link).toMatch(/^http:\/\/localhost(:\d+)?\/invite#[\w-]{43}$/);
    expect(screen.getByText(/only opens on this computer/i)).toBeInTheDocument();
    expect(screen.getByText(/not emailed/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(
      await screen.findByRole('button', { name: 'Cancel invite for friend@example.com' })
    );
    await waitFor(() => expect(screen.queryByText(/invites not used yet/i)).toBeNull());
    await expect(acceptInvite(link.split('#')[1]!)).rejects.toThrow(/cancelled/);
  });

  it('does not offer admin on an invite', async () => {
    const user = userEvent.setup();
    open('/users');
    await user.click(await screen.findByRole('button', { name: /invite someone/i }));
    screen.getByRole('combobox', { name: 'Role' }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findAllByRole('option')).toHaveLength(3);
  });

  it('saves a role change on the server', async () => {
    await addMember('friend@example.com');
    const user = userEvent.setup();
    open('/users');
    (await screen.findByRole('combobox', { name: 'Role for Sam Friend' })).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('option', { name: /manager/i }));

    await waitFor(async () => {
      const roles = (await h.storage.getMembershipsByOrg(orgId)).map((m) => m.role);
      expect(roles.sort()).toEqual(['ADMIN', 'MANAGER']);
    });
  });

  it('removes someone', async () => {
    await addMember('friend@example.com');
    const user = userEvent.setup();
    open('/users');
    await screen.findByText('friend@example.com');
    await user.click(screen.getByRole('button', { name: /remove user/i }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' })
    );

    await waitFor(() => expect(screen.queryByText('friend@example.com')).toBeNull());
    expect(await h.storage.getMembershipsByOrg(orgId)).toHaveLength(1);
  });

  it('says why a removal was refused', async () => {
    const { id } = h.auth.getCurrentUser()!;
    expect((await h.auth.removeUser(id, orgId)).error).toMatch(/needs an admin/);
  });
});

describe('the invite page', () => {
  it('creates an account and lands in the property', async () => {
    const { token } = await createInvite(orgId, 'CONTRIBUTOR');
    await h.auth.logout();
    const user = userEvent.setup();
    open(`/invite#${token}`);

    expect(await screen.findByText('Join Workshop')).toBeInTheDocument();
    await user.type(await screen.findByLabelText('Name'), 'Sam');
    await user.type(screen.getByLabelText('Email'), 'sam@example.com');
    await user.type(screen.getByLabelText('Password'), NEW_PASSWORD);
    await user.click(screen.getByRole('button', { name: /create account and join/i }));

    expect(await screen.findByText('dashboard Workshop as CONTRIBUTOR')).toBeInTheDocument();
  });

  it('brings someone with an account back after signing in, and selects the property', async () => {
    const { token } = await createInvite(orgId, 'MANAGER');
    await h.auth.signup('sam@example.com', PASSWORD, 'Sam');
    await h.storage.createOrganization({ name: 'Their own', type: 'home' } as never);
    await h.auth.logout();
    const user = userEvent.setup();
    open(`/invite#${token}`);

    await user.click(await screen.findByRole('link', { name: /already have an account/i }));
    await user.type(await screen.findByLabelText('Email'), 'sam@example.com');
    await user.type(screen.getByLabelText('Password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Login' }));
    await user.click(await screen.findByRole('button', { name: 'Join' }));

    expect(await screen.findByText('dashboard Workshop as MANAGER')).toBeInTheDocument();
  });

  it('counts as joined even if the properties cannot be read back', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    await h.auth.signup('sam@example.com', PASSWORD, 'Sam');
    const user = userEvent.setup();
    open(`/invite#${token}`);
    const join = await screen.findByRole('button', { name: 'Join' });
    vi.spyOn(h.storage, 'getMemberships').mockRejectedValue(new Error('Offline.'));

    await user.click(join);

    expect(await screen.findByText(/^dashboard/)).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('You joined Workshop');
  });

  it('keeps the joined property when an older read finishes late', async () => {
    const { token } = await createInvite(orgId, 'VIEWER');
    await h.auth.signup('sam@example.com', PASSWORD, 'Sam');
    await h.storage.createOrganization({ name: 'Their own', type: 'home' } as never);
    const before = await h.storage.getMemberships();
    let finishOldRead: () => void = () => {};
    vi.spyOn(h.storage, 'getMemberships').mockImplementationOnce(
      () => new Promise((resolve) => (finishOldRead = () => resolve(before)))
    );
    const user = userEvent.setup();
    open(`/invite#${token}`);
    await user.click(await screen.findByRole('button', { name: 'Join' }));
    await screen.findByText('dashboard Workshop as VIEWER');

    await act(async () => finishOldRead());

    expect(screen.getByText('dashboard Workshop as VIEWER')).toBeInTheDocument();
  });

  it.each([
    ['/invite#made-up', /has been used, was cancelled, or has expired/i],
    ['/invite', /missing its code/i],
  ])('explains a link that does not work: %s', async (entry, message) => {
    open(entry);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
  });
});

describe('a request the server refuses', () => {
  const reject = (reason: unknown) =>
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));

  it('is announced when the page did not handle it', async () => {
    open('/dashboard');
    await screen.findByText(/dashboard Workshop/);
    reject(new ApiError(403, 'Your role does not allow that.'));
    expect(toast.error).toHaveBeenCalledWith('Your role does not allow that.', expect.anything());
  });

  it('stays quiet about an ended session and errors that are not ours', async () => {
    open('/dashboard');
    await screen.findByText(/dashboard Workshop/);
    reject(new ApiError(401, 'Sign in to continue.'));
    reject(new Error('something internal'));
    expect(toast.error).not.toHaveBeenCalled();
  });
});

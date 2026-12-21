import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { setAuthProvider } from '@/lib/auth';
import { LocalStorageAuthProvider } from '@/lib/auth/providers/localStorage';
import { disableMfa, enableMfa, regenerateBackupCodes, startMfaSetup } from '@/lib/auth/mfaApi';
import { TwoStepSignInCard } from '@/components/settings/TwoStepSignIn';
import Auth from '@/pages/Auth';
import { base32Decode, hotp, timeStep } from '../../server/auth/totp';
import { createHarness, PASSWORD, type Harness } from './harness';

/**
 * Two-step sign-in from the browser side: the API auth provider, the settings
 * card and the sign-in page, all against the real in-process server.
 */

vi.mock('sonner', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

const EMAIL = 'client@example.com';
let h: Harness;
let clock: number;

const codeFor = (secret: string) => hotp(base32Decode(secret.replace(/\s/g, '')), timeStep(clock));
const tick = () => {
  clock += 30_000;
};

/** Turn two-step on through the client calls, then move past the step enable used. */
async function enableForSignedInUser(): Promise<{ secret: string; backupCodes: string[] }> {
  const { secret } = await startMfaSetup();
  const { backupCodes } = await enableMfa(PASSWORD, codeFor(secret));
  tick();
  return { secret, backupCodes };
}

beforeEach(async () => {
  clock = 1_700_000_000_000;
  h = createHarness({ now: () => clock });
  await h.ready;
  vi.stubGlobal('fetch', h.fetch);
  setAuthProvider(h.auth);
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
  await h.auth.signup(EMAIL, PASSWORD, 'Client Person');
});

afterEach(() => {
  setAuthProvider(null);
  vi.unstubAllGlobals();
});

describe('ApiAuthProvider with two-step sign-in', () => {
  it('stops at the password with a token, then signs in with a code', async () => {
    const { secret } = await enableForSignedInUser();
    await h.auth.logout();

    const first = await h.auth.login(EMAIL, PASSWORD);
    expect(first.user).toBeNull();
    expect(first.error).toBeUndefined();
    expect(first.mfaToken).toEqual(expect.any(String));
    expect(h.auth.getCurrentUser()).toBeNull();
    expect(await h.auth.validateSession()).toBe(false);

    const done = await h.auth.completeMfaLogin(first.mfaToken!, codeFor(secret));
    expect(done.user).toMatchObject({ email: EMAIL, mfaEnabled: true, hasPassword: true });
    expect(await h.auth.validateSession()).toBe(true);
  });

  it('keeps the token after a wrong code and drops it when it expires', async () => {
    const { secret } = await enableForSignedInUser();
    await h.auth.logout();
    const { mfaToken } = await h.auth.login(EMAIL, PASSWORD);

    const wrong = await h.auth.completeMfaLogin(mfaToken!, 'ZZZZZ-ZZZZZ');
    expect(wrong).toEqual({ user: null, error: 'That code is not right.', restart: false });

    clock += 5 * 60 * 1000;
    const expired = await h.auth.completeMfaLogin(mfaToken!, codeFor(secret));
    expect(expired.restart).toBe(true);
    expect(expired.error).toMatch(/password again/);
  });

  it('still signs straight in when two-step is off', async () => {
    await h.auth.logout();
    const result = await h.auth.login(EMAIL, PASSWORD);
    expect(result.user).toMatchObject({ email: EMAIL, mfaEnabled: false });
    expect(result.mfaToken).toBeUndefined();
  });

  it('the browser-only provider never has a code step', async () => {
    const result = await new LocalStorageAuthProvider().completeMfaLogin();
    expect(result).toMatchObject({ user: null, restart: true });
  });
});

describe('mfaApi', () => {
  it('turns two-step off and replaces backup codes', async () => {
    const { secret, backupCodes } = await enableForSignedInUser();
    const fresh = await regenerateBackupCodes(PASSWORD, backupCodes[0]!);
    expect(fresh.backupCodes).toHaveLength(10);
    expect(await disableMfa(PASSWORD, codeFor(secret))).toEqual({ ok: true });
  });

  it('passes the server message through on refusal', async () => {
    await startMfaSetup();
    await expect(enableMfa('wrong password entirely', '123456')).rejects.toThrow(
      'Your password is incorrect.'
    );
  });

  it('says the server is unreachable when the request fails', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await expect(startMfaSetup()).rejects.toThrow('Could not reach the server.');
  });
});

function renderCard() {
  return render(
    <AuthProvider>
      <TwoStepSignInCard />
    </AuthProvider>
  );
}

describe('TwoStepSignInCard', () => {
  it('sets up: QR and key, code and password, then the backup codes once', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => 'blob:codes');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    // jsdom cannot follow a download link.
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderCard();

    expect(await screen.findByText(/^Off\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set up' }));

    const qr = await screen.findByRole('img', { name: /QR code/ });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    const secret = screen.getByTestId('mfa-secret').textContent!;
    expect(secret.replace(/\s/g, '')).toMatch(/^[A-Z2-7]{32}$/);

    const code = screen.getByLabelText('Code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await user.type(code, codeFor(secret));
    await user.type(screen.getByLabelText('Current password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    const list = await screen.findByRole('list', { name: 'Backup codes' });
    const codes = within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(codes).toHaveLength(10);
    expect(toast.success).toHaveBeenCalledWith('Two-step sign-in is on');

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(codes[0]!));
    await user.click(screen.getByRole('button', { name: 'Download (.txt)' }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click.mock.contexts[0]).toMatchObject({ download: 'brassworth-backup-codes.txt' });
    click.mockRestore();

    await user.click(screen.getByRole('button', { name: "I've saved these" }));
    expect(screen.queryByRole('list', { name: 'Backup codes' })).not.toBeInTheDocument();
    expect(await screen.findByText(/^On\./)).toBeInTheDocument();
  });

  it('shows the server refusal and stays on the form when the code is wrong', async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Set up' }));
    await screen.findByTestId('mfa-secret');

    await user.type(screen.getByLabelText('Code'), '000000');
    await user.type(screen.getByLabelText('Current password'), 'not the password at all');
    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Your password is incorrect.'));
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument();
  });

  it('cancelling setup returns to the off state', async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Set up' }));
    await screen.findByTestId('mfa-secret');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Set up' })).toBeInTheDocument();
  });

  it('when on, makes new backup codes and turns off with password and code', async () => {
    const user = userEvent.setup();
    const { secret, backupCodes } = await enableForSignedInUser();
    renderCard();

    expect(await screen.findByText(/^On\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New backup codes' }));
    await user.type(screen.getByLabelText('Code'), backupCodes[0]!);
    await user.type(screen.getByLabelText('Current password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Make new backup codes' }));
    const list = await screen.findByRole('list', { name: 'Backup codes' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((i) => i.textContent)
    ).not.toContain(backupCodes[1]);
    await user.click(screen.getByRole('button', { name: "I've saved these" }));

    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    await user.type(screen.getByLabelText('Code'), 'WRONG-CODES');
    await user.type(screen.getByLabelText('Current password'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('That code is not right.'));

    await user.clear(screen.getByLabelText('Code'));
    await user.type(screen.getByLabelText('Code'), codeFor(secret));
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(await screen.findByText(/^Off\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set up' })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Two-step sign-in is off');
  });
});

function renderSignIn() {
  return render(
    <MemoryRouter initialEntries={['/auth']}>
      <AuthProvider>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/dashboard" element={<p>Dashboard here</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

async function enterPassword(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Password'), PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Login' }));
}

describe('sign-in code step', () => {
  let secret: string;
  let backupCodes: string[];

  beforeEach(async () => {
    ({ secret, backupCodes } = await enableForSignedInUser());
    await h.auth.logout();
  });

  it('asks for the authenticator code after the password, then continues to the app', async () => {
    const user = userEvent.setup();
    renderSignIn();
    await enterPassword(user);

    expect(
      await screen.findByText('Enter the 6-digit code from your authenticator app.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Login' })).not.toBeInTheDocument();
    const code = screen.getByLabelText('Authentication code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');

    await user.type(code, codeFor(secret));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Dashboard here')).toBeInTheDocument();
  });

  it('stays on the step after a wrong code', async () => {
    const user = userEvent.setup();
    renderSignIn();
    await enterPassword(user);

    await user.type(await screen.findByLabelText('Authentication code'), '000000');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('That code is not right.'));
    expect(screen.getByLabelText('Authentication code')).toHaveValue('');
  });

  it('takes a backup code instead', async () => {
    const user = userEvent.setup();
    renderSignIn();
    await enterPassword(user);

    await user.click(await screen.findByRole('button', { name: 'Use a backup code' }));
    const field = screen.getByLabelText('Backup code');
    expect(field).toHaveAttribute('inputmode', 'text');
    expect(screen.getByText(/backup codes you saved/)).toBeInTheDocument();
    await user.type(field, backupCodes[2]!);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Dashboard here')).toBeInTheDocument();
  });

  it('goes back to the password when the sign-in timed out', async () => {
    const user = userEvent.setup();
    renderSignIn();
    await enterPassword(user);
    await screen.findByLabelText('Authentication code');

    clock += 5 * 60 * 1000;
    await user.type(screen.getByLabelText('Authentication code'), codeFor(secret));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('tab', { name: 'Login' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/password again/));
  });

  it('start over returns to the password form', async () => {
    const user = userEvent.setup();
    renderSignIn();
    await enterPassword(user);
    await user.click(await screen.findByRole('button', { name: 'Start over' }));
    expect(await screen.findByRole('tab', { name: 'Login' })).toBeInTheDocument();
  });
});

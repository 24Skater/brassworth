import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { User } from '@/types';
import { setStorageProvider } from '@/lib/storage';
import { createHarness, PASSWORD, type Harness } from './harness';

/**
 * The property context in server mode, against the real in-process server.
 * A brand-new account has no property selected, so creating its first one must
 * not depend on one being selected already.
 */

let viewer: User | null = null;
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: viewer }),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));

// Imported after the mock so the context picks up the mocked useAuth.
const { OrganizationProvider, useOrganization } = await import('@/contexts/OrganizationContext');

const wrapper = ({ children }: { children: ReactNode }) => (
  <OrganizationProvider>{children}</OrganizationProvider>
);

let h: Harness;

beforeEach(async () => {
  h = createHarness();
  await h.ready;
  setStorageProvider(h.storage);
  const { user } = await h.auth.signup('new@example.com', PASSWORD, 'New Person');
  viewer = user;
});

afterEach(() => {
  viewer = null;
});

describe('OrganizationContext in server mode', () => {
  it('creates the first property for an account that has none', async () => {
    const { result } = renderHook(() => useOrganization(), { wrapper });

    await act(async () => {
      await result.current.createOrganization('My House', 'home');
    });

    await waitFor(() => expect(result.current.currentOrg?.name).toBe('My House'));
    const saved = await h.storage.getOrganizations();
    expect(saved.map((o) => o.name)).toEqual(['My House']);
  });

  it('lets the creator add to the new property', async () => {
    const { result } = renderHook(() => useOrganization(), { wrapper });

    await act(async () => {
      await result.current.createOrganization('My House', 'home');
    });
    await waitFor(() => expect(result.current.currentOrg).not.toBeNull());

    const location = await h.storage.createLocation({
      name: 'Garage',
      organizationId: result.current.currentOrg?.id,
    } as never);
    expect(location.name).toBe('Garage');
  });
});

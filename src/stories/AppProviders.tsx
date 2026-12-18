import { useState, type ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { OrganizationProvider } from '@/contexts/OrganizationContext';
import { RolesProvider } from '@/contexts/RolesContext';
import type { ItemEvent, UserRole } from '@/types';
import { seedStorage } from './appFixtures';

interface AppProvidersProps {
  /** The signed-in user's role in the seeded organisation. */
  role?: UserRole;
  /** Events written to storage before the providers mount. */
  events?: ItemEvent[];
  children: ReactNode;
}

/**
 * The app's real Auth, Organization and Roles providers, backed by seeded
 * localStorage. Seeding runs in a state initialiser so it finishes before any
 * provider reads storage on mount.
 */
export function AppProviders({ role = 'ADMIN', events = [], children }: AppProvidersProps) {
  useState(() => seedStorage(role, events));

  return (
    <AuthProvider>
      <OrganizationProvider>
        <RolesProvider>{children}</RolesProvider>
      </OrganizationProvider>
    </AuthProvider>
  );
}

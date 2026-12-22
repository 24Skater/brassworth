import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import { Membership, Organization, UserRole } from '@/types';
import { storage, getStorageProvider } from '@/lib/storage';
import { ApiStorageProvider } from '@/lib/storage/providers/apiProvider';
import { useAuth } from './AuthContext';
import { createRoleProvider } from '@/lib/auth';
import { ApiRoleProvider } from '@/lib/auth/providers/api';

interface OrganizationContextType {
  currentOrg: Organization | null;
  organizations: Organization[];
  setCurrentOrg: (org: Organization | null) => void;
  createOrganization: (
    name: string,
    type: Organization['type'],
    address?: string
  ) => Promise<Organization>;
  updateOrganization: (id: string, updates: Partial<Organization>) => Promise<void>;
  deleteOrganization: (id: string) => Promise<void>;
  /** Read the properties again, after joining one, and select it. */
  reloadOrganizations: (selectId: string) => Promise<void>;
  /** False until the signed-in person's properties have been read. */
  isLoaded: boolean;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [currentOrg, setCurrentOrgState] = useState<Organization | null>(null);

  /**
   * Selecting a property also tells the storage provider which tenant it is
   * acting for. The local providers do not care — organizationId is just a
   * column they filter on — but the API provider puts it in the URL, and a
   * provider that was never told would read nothing at all.
   */
  const setCurrentOrg = useCallback((org: Organization | null) => {
    setCurrentOrgState(org);

    const provider = getStorageProvider();
    if (provider instanceof ApiStorageProvider) {
      provider.setOrganization(org?.id ?? null);
    }
  }, []);
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  const [isLoaded, setIsLoaded] = useState(false);
  const latestLoad = useRef(0);

  const reloadOrganizations = async (selectId?: string) => {
    // A slow earlier read must not undo a later one.
    const load = ++latestLoad.current;
    // The server refuses data until a temporary password is replaced; wait for that.
    if (user?.mustChangePassword) return;
    if (!user) {
      setOrganizations([]);
      setCurrentOrg(null);
      setIsLoaded(false);
      return;
    }

    let orgs: Organization[];
    let memberships: Membership[];
    try {
      orgs = await storage.getOrganizations();
      memberships = await storage.getMemberships();
    } finally {
      if (load === latestLoad.current) setIsLoaded(true);
    }
    if (load !== latestLoad.current) return;
    const userOrgs = orgs.filter((org) =>
      memberships.some((m) => m.userId === user.id && m.organizationId === org.id)
    );
    // Before a property is selected, because selecting one looks the role up.
    const roles = createRoleProvider();
    if (roles instanceof ApiRoleProvider) {
      roles.hydrate(memberships.flatMap((m) => (m.role ? [{ ...m, role: m.role }] : [])));
    }
    setOrganizations(userOrgs);

    const next = userOrgs.find((org) => org.id === selectId) ?? (currentOrg ? null : userOrgs[0]);
    // Never cleared here: a property may have been created while this was loading.
    if (next) setCurrentOrg(next);
  };

  useEffect(() => {
    void reloadOrganizations();
  }, [user]);

  const createOrganization = async (
    name: string,
    type: Organization['type'],
    address?: string
  ): Promise<Organization> => {
    if (!user) throw new Error('User must be logged in');

    const provider = getStorageProvider();
    if (provider instanceof ApiStorageProvider) {
      // The server creates the membership and ADMIN role itself, and needs no
      // property selected; the collection writes below would, which a new account lacks.
      const created = await provider.createOrganization({ name, type, address });
      createRoleProvider().setUserRole(user.id, created.id, 'ADMIN' as UserRole);
      setOrganizations([...organizations, created]);
      setCurrentOrg(created);
      return created;
    }

    const newOrg: Organization = {
      id: crypto.randomUUID(),
      name,
      type,
      address,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const orgs = await storage.getOrganizations();
    await storage.setOrganizations([...orgs, newOrg]);

    const memberships = await storage.getMemberships();
    await storage.setMemberships([
      ...memberships,
      {
        id: crypto.randomUUID(),
        userId: user.id,
        organizationId: newOrg.id,
      },
    ]);

    // Assign ADMIN role to the creator
    const roleProvider = createRoleProvider();
    await roleProvider.setUserRole(user.id, newOrg.id, 'ADMIN' as UserRole);

    setOrganizations([...organizations, newOrg]);
    setCurrentOrg(newOrg);
    return newOrg;
  };

  const updateOrganization = async (id: string, updates: Partial<Organization>) => {
    // A single-row update every provider has: the server has no bulk
    // "replace all organisations" route, so a replace failed in server mode.
    const saved = await getStorageProvider().updateOrganization(id, updates);
    setOrganizations((orgs) => orgs.map((org) => (org.id === id ? saved : org)));
    if (currentOrg?.id === id) {
      setCurrentOrg(saved);
    }
  };

  const deleteOrganization = async (id: string) => {
    const provider = getStorageProvider();
    await provider.deleteOrganization(id);
    if (!(provider instanceof ApiStorageProvider)) {
      // The server removes memberships with the property; local storage does not.
      const memberships = await storage.getMemberships();
      await storage.setMemberships(memberships.filter((m) => m.organizationId !== id));
    }

    const remainingOrgs = organizations.filter((org) => org.id !== id);
    setOrganizations(remainingOrgs);
    if (currentOrg?.id === id) {
      setCurrentOrg(remainingOrgs[0] || null);
    }
  };

  return (
    <OrganizationContext.Provider
      value={{
        currentOrg,
        organizations,
        setCurrentOrg,
        createOrganization,
        updateOrganization,
        deleteOrganization,
        reloadOrganizations,
        isLoaded,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error('useOrganization must be used within an OrganizationProvider');
  }
  return context;
}

/** The current property's currency, or undefined outside a property (stories, tests). */
export function useCurrentCurrency(): string | undefined {
  return useContext(OrganizationContext)?.currentOrg?.currency ?? undefined;
}

import type { Item, ItemEvent, Organization, User, UserRole } from '@/types';

/** Realistic data shared by the app-component stories. */
export const ORG: Organization = {
  id: 'org-home',
  name: 'Whitfield Home',
  type: 'home',
  createdAt: '2024-01-05T09:00:00.000Z',
  updatedAt: '2024-01-05T09:00:00.000Z',
};

export const CURRENT_USER: User = {
  id: 'user-dana',
  email: 'dana@whitfield.example',
  name: 'Dana Whitfield',
  createdAt: '2024-01-05T09:00:00.000Z',
};

export const OTHER_USER: User = {
  id: 'user-marcus',
  email: 'marcus@whitfield.example',
  name: 'Marcus Lee',
  createdAt: '2024-03-12T14:30:00.000Z',
};

const stamp = '2024-02-01T10:00:00.000Z';

export const DRILL: Item = {
  id: 'item-drill',
  organizationId: ORG.id,
  name: 'Milwaukee M18 Drill',
  brand: 'Milwaukee',
  model: '2804-20',
  categoryId: 'cat-tools',
  locationId: 'loc-garage',
  purchaseDate: '2024-02-01',
  purchasePrice: 189,
  currentEstimatedValue: 150,
  depreciationMethod: 'STRAIGHT_LINE',
  usefulLifeMonths: 96,
  salvageValue: 30,
  condition: 'GOOD',
  quantity: 1,
  isArchived: false,
  tags: ['cordless'],
  createdAt: stamp,
  updatedAt: stamp,
};

export const LAPTOP: Item = {
  ...DRILL,
  id: 'item-laptop',
  name: 'ThinkPad T14',
  brand: 'Lenovo',
  model: 'T14 Gen 4',
  categoryId: 'cat-it',
  locationId: 'loc-office',
  purchasePrice: 1249,
  condition: 'NEW',
};

export const SOCKETS: Item = {
  ...DRILL,
  id: 'item-sockets',
  name: 'Socket set, 3/8 in',
  brand: undefined,
  purchasePrice: 64.5,
  quantity: 3,
  condition: 'FAIR',
  isArchived: false,
};

export const BROKEN_SAW: Item = {
  ...DRILL,
  id: 'item-saw',
  name: 'Circular saw',
  brand: 'DeWalt',
  purchasePrice: 139.99,
  condition: 'DAMAGED',
};

export const ITEMS: Item[] = [DRILL, LAPTOP, SOCKETS, BROKEN_SAW];

export const CATEGORY_NAMES: Record<string, string> = {
  'cat-tools': 'Power tools',
  'cat-it': 'IT equipment',
};
export const LOCATION_NAMES: Record<string, string> = {
  'loc-garage': 'Garage',
  'loc-office': 'Home office',
};

export const getCategoryName = (id?: string): string =>
  (id && CATEGORY_NAMES[id]) || 'Uncategorised';
export const getLocationName = (id?: string): string => (id && LOCATION_NAMES[id]) || 'Unplaced';

const day = 24 * 60 * 60 * 1000;
const ago = (days: number): string => new Date(Date.now() - days * day).toISOString();

const event = (
  n: number,
  type: ItemEvent['type'],
  daysAgo: number,
  extra: Partial<ItemEvent> = {}
): ItemEvent => ({
  id: `evt-${n}`,
  itemId: DRILL.id,
  organizationId: ORG.id,
  type,
  occurredAt: ago(daysAgo),
  createdAt: ago(daysAgo),
  ...extra,
});

/** A drill that was bought, lent, returned, repaired and is now lent out and overdue. */
export const DRILL_HISTORY: ItemEvent[] = [
  event(1, 'ACQUIRED', 400, { amount: 189, note: 'Home Depot, with two batteries' }),
  event(2, 'LOANED_OUT', 200, { counterparty: 'Marcus Lee', expectedBackOn: ago(185) }),
  event(3, 'RETURNED', 190, { counterparty: 'Marcus Lee' }),
  event(4, 'SENT_FOR_REPAIR', 90, { counterparty: 'Tool Doctor', expectedBackOn: ago(75) }),
  event(5, 'REPAIR_COMPLETED', 80, { amount: 42.5, note: 'New chuck' }),
  event(6, 'LOANED_OUT', 30, { counterparty: 'Priya Nair', expectedBackOn: ago(10) }),
];

export const DRILL_LOANED: ItemEvent[] = [
  event(1, 'ACQUIRED', 120, { amount: 189 }),
  event(2, 'LOANED_OUT', 3, { counterparty: 'Marcus Lee', expectedBackOn: ago(-11) }),
];

export function seedStorage(role: UserRole, events: ItemEvent[]): void {
  const put = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
  const now = Date.now();

  put('brassworth_all_users', [CURRENT_USER, OTHER_USER]);
  put('brassworth_user', CURRENT_USER);
  put('brassworth_session', {
    userId: CURRENT_USER.id,
    token: 'storybook-session',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + day).toISOString(),
    rememberMe: false,
  });
  put('brassworth_organizations', [ORG]);
  put('brassworth_memberships', [{ id: 'mem-1', userId: CURRENT_USER.id, organizationId: ORG.id }]);
  put('brassworth_user_roles', [
    { id: 'role-1', userId: CURRENT_USER.id, organizationId: ORG.id, role },
    { id: 'role-2', userId: OTHER_USER.id, organizationId: ORG.id, role: 'CONTRIBUTOR' },
  ]);
  put('brassworth_items', ITEMS);
  put('brassworth_item_events', events);
  put('brassworth_photos', []);
}

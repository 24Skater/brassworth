import { z } from 'zod';
import {
  categories,
  documents,
  gearProfiles,
  itemEvents,
  items,
  locations,
  photos,
  priceObservations,
  savingsContributions,
  tags,
  userRoles,
  wishlistEntries,
} from '../db/schema';
import type { Permission } from '../auth/access';

/**
 * The tenant-scoped collections, described once.
 *
 * Every one of these behaves identically over the wire — list, create, update,
 * delete, replace — differing only in its table and its validation. Writing
 * eleven near-identical route sets would multiply the number of places the
 * authorisation guard could be forgotten, which is the one mistake that matters
 * here. One generic router means the guard is applied in exactly one place.
 */

const optionalString = z.string().max(2000).optional().nullable();

/** Ids become client routes (/items/:id), so path syntax like `../` is refused. */
export const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;
const recordId = z.string().regex(RECORD_ID).optional();

/** Rendered as links a user clicks: `javascript:` and `data:` are script and spoofing. */
const webUrl = z
  .string()
  .max(2000)
  .refine(
    (value) => value === '' || (URL.canParse(value) && /^https?:$/.test(new URL(value).protocol))
  )
  .optional()
  .nullable();

// Exactly what FileReader.readAsDataURL yields for the app's uploads; no remote URLs (tracking).
const IMAGE_TYPES = 'png|jpeg|webp|gif|avif|heic|heif|bmp';
const photoDataUrl = new RegExp(`^data:image/(${IMAGE_TYPES});base64,`);
const documentDataUrl = new RegExp(`^data:(image/(${IMAGE_TYPES})|application/pdf);base64,`);

/** Largest whole-collection PUT; far above any real collection, well below a DoS. */
export const MAX_REPLACE_ROWS = 10_000;

/**
 * The update form of a create schema: every field optional, id dropped, and
 * defaults removed — zod 4 applies defaults inside `.partial()`, which would
 * silently reset e.g. `condition` to GOOD on every rename.
 */
function patchOf(schema: z.ZodObject) {
  const { id: _id, ...shape } = schema.shape;
  return z.object(
    Object.fromEntries(
      Object.entries(shape).map(([key, field]) => [
        key,
        (field instanceof z.ZodDefault
          ? (field.removeDefault() as z.ZodType)
          : (field as z.ZodType)
        ).optional(),
      ])
    )
  );
}

/** A SQLite constraint (foreign key, unique, not null) failure: the client's fault, a 400. */
export function isConstraintError(error: unknown): boolean {
  for (let e = error; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
    if (String((e as { code?: unknown }).code).startsWith('SQLITE_CONSTRAINT')) return true;
  }
  return false;
}

const itemSchema = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(300),
  description: optionalString,
  categoryId: optionalString,
  locationId: optionalString,
  brand: optionalString,
  model: optionalString,
  serialNumber: optionalString,
  gearProfileId: optionalString,
  purchaseDate: optionalString,
  warrantyUntil: optionalString,
  purchasePrice: z.number().optional().nullable(),
  purchaseLocation: z.enum(['STORE', 'ONLINE', 'DONATION', 'OTHER']).optional().nullable(),
  purchaseSourceName: optionalString,
  currentEstimatedValue: z.number().optional().nullable(),
  depreciationMethod: z
    .enum(['NONE', 'STRAIGHT_LINE', 'DECLINING_BALANCE', 'MANUAL'])
    .optional()
    .nullable(),
  usefulLifeMonths: z.number().int().optional().nullable(),
  declineRatePerYear: z.number().optional().nullable(),
  salvageValue: z.number().optional().nullable(),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED', 'DISPOSED']).default('GOOD'),
  quantity: z.number().int().positive().default(1),
  notes: optionalString,
  isArchived: z.boolean().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const itemEventSchema = z.object({
  id: recordId,
  itemId: z.string().min(1),
  type: z.enum([
    'ACQUIRED',
    'LOANED_OUT',
    'RETURNED',
    'BROKE',
    'SENT_FOR_REPAIR',
    'REPAIR_COMPLETED',
    'SOLD',
    'LOST',
    'MOVED',
    'VALUE_REASSESSED',
    'NOTE',
  ]),
  occurredAt: z.string().min(1),
  note: optionalString,
  counterparty: optionalString,
  expectedBackOn: optionalString,
  amount: z.number().optional().nullable(),
  locationId: optionalString,
  createdAt: z.string().optional(),
});

const locationSchema = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(200),
  parentLocationId: optionalString,
  notes: optionalString,
});

const categorySchema = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(200),
  description: optionalString,
});

const tagSchema = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(120),
});

const photoSchema = z.object({
  id: recordId,
  itemId: z.string().min(1),
  fileUrl: z.string().regex(photoDataUrl),
  caption: optionalString,
  takenAt: z.string().min(1),
});

const documentSchema = z.object({
  id: recordId,
  itemId: optionalString,
  type: z.enum(['RECEIPT', 'WARRANTY', 'APPRAISAL', 'INSURANCE_POLICY', 'OTHER']).default('OTHER'),
  fileName: z.string().min(1).max(500),
  fileUrl: z.string().regex(documentDataUrl),
  uploadedAt: z.string().min(1),
});

const wishlistSchema = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(300),
  brand: optionalString,
  model: optionalString,
  categoryId: optionalString,
  targetPrice: z.number().nonnegative().optional().nullable(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  notes: optionalString,
  url: webUrl,
  purchasedItemId: optionalString,
  purchasedAt: optionalString,
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const savingsSchema = z.object({
  id: recordId,
  wishlistEntryId: z.string().min(1),
  // Negative is a withdrawal, so this is deliberately not nonnegative.
  amount: z.number().finite(),
  occurredAt: z.string().min(1),
  note: optionalString,
  createdAt: z.string().optional(),
});

const priceSchema = z.object({
  id: recordId,
  wishlistEntryId: z.string().min(1),
  amount: z.number().nonnegative(),
  currency: optionalString,
  observedAt: z.string().min(1),
  source: z.enum(['MANUAL', 'FEED']).default('MANUAL'),
  url: webUrl,
  note: optionalString,
  createdAt: z.string().optional(),
});

const userRoleSchema = z.object({
  id: recordId,
  userId: z.string().min(1),
  role: z.enum(['ADMIN', 'MANAGER', 'CONTRIBUTOR', 'VIEWER']),
});

/**
 * A gear profile the organisation wrote itself.
 *
 * `source` is not accepted from the client and `licence` is not stored: every
 * row in this table is a USER record by construction, and letting a request
 * declare otherwise would let somebody mint rows that the UI treats as
 * read-only catalogue data.
 *
 * `specs` arrives as an array and is stored as JSON text, because specs vary by
 * product type — columns would mean a new column per type.
 */
const gearSpecSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(200),
  unit: z.string().trim().max(20).optional(),
});

const gearProfileFields = z.object({
  id: recordId,
  brand: z.string().trim().min(1).max(120),
  model: z.string().trim().min(1).max(120),
  productType: z.string().trim().max(120).optional().nullable(),
  specs: z.union([z.array(gearSpecSchema).max(80), z.string()]).optional(),
  manualUrl: webUrl,
  partsUrl: webUrl,
  productUrl: webUrl,
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const serialiseSpecs = (specs: unknown) =>
  typeof specs === 'string' ? specs : JSON.stringify(specs ?? []);

const gearProfileSchema = gearProfileFields.transform((profile) => ({
  ...profile,
  specs: serialiseSpecs(profile.specs),
}));

const gearProfilePatch = patchOf(gearProfileFields).transform((changes) =>
  changes.specs === undefined ? changes : { ...changes, specs: serialiseSpecs(changes.specs) }
);

export interface CollectionSpec {
  table:
    | typeof items
    | typeof itemEvents
    | typeof locations
    | typeof categories
    | typeof tags
    | typeof photos
    | typeof documents
    | typeof userRoles
    | typeof wishlistEntries
    | typeof savingsContributions
    | typeof priceObservations
    | typeof gearProfiles;
  schema: z.ZodType<Record<string, unknown>>;
  /** Validates PATCH bodies: all fields optional, no id, no defaults. */
  patch: z.ZodType<Record<string, unknown>>;
  /** Permission needed to read. */
  read: Permission;
  /** Permission needed to create, update, replace or delete. */
  write: Permission;
}

export const COLLECTIONS = {
  items: {
    table: items,
    schema: itemSchema,
    patch: patchOf(itemSchema),
    read: 'canViewItems',
    write: 'canAddItems',
  },
  'item-events': {
    table: itemEvents,
    schema: itemEventSchema,
    patch: patchOf(itemEventSchema),
    read: 'canViewItems',
    write: 'canAddItems',
  },
  locations: {
    table: locations,
    schema: locationSchema,
    patch: patchOf(locationSchema),
    read: 'canViewItems',
    write: 'canManageLocations',
  },
  categories: {
    table: categories,
    schema: categorySchema,
    patch: patchOf(categorySchema),
    read: 'canViewItems',
    write: 'canManageCategories',
  },
  tags: {
    table: tags,
    schema: tagSchema,
    patch: patchOf(tagSchema),
    read: 'canViewItems',
    write: 'canManageCategories',
  },
  photos: {
    table: photos,
    schema: photoSchema,
    patch: patchOf(photoSchema),
    read: 'canViewItems',
    write: 'canEditItems',
  },
  documents: {
    table: documents,
    schema: documentSchema,
    patch: patchOf(documentSchema),
    read: 'canViewItems',
    write: 'canEditItems',
  },
  wishlist: {
    table: wishlistEntries,
    schema: wishlistSchema,
    patch: patchOf(wishlistSchema),
    read: 'canViewItems',
    write: 'canAddItems',
  },
  savings: {
    table: savingsContributions,
    schema: savingsSchema,
    patch: patchOf(savingsSchema),
    read: 'canViewItems',
    write: 'canAddItems',
  },
  prices: {
    table: priceObservations,
    schema: priceSchema,
    patch: patchOf(priceSchema),
    read: 'canViewItems',
    write: 'canAddItems',
  },
  'gear-profiles': {
    table: gearProfiles,
    schema: gearProfileSchema,
    patch: gearProfilePatch,
    read: 'canViewItems',
    write: 'canAddItems',
  },
  'user-roles': {
    table: userRoles,
    schema: userRoleSchema,
    patch: patchOf(userRoleSchema),
    read: 'canViewItems',
    write: 'canManageUsers',
  },
} as const satisfies Record<string, CollectionSpec>;

export type CollectionName = keyof typeof COLLECTIONS;

export function isCollection(value: string): value is CollectionName {
  return Object.prototype.hasOwnProperty.call(COLLECTIONS, value);
}

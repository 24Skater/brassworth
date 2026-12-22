import { describe, it, expect, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp } from '../../server/app';
import { createDatabase, migrate, type Database } from '../../server/db';
import { gearProfiles, itemEvents, items, photos, wishlistEntries } from '../../server/db/schema';
import { MAX_REPLACE_ROWS, isConstraintError } from '../../server/routes/collections';

/**
 * The pentest payloads against the generic collection routes, replayed.
 *
 * Every refusal is checked twice: the status the client sees, and the database
 * afterwards, because a 400 that still wrote the row would be worse than a 500.
 */

const PASSWORD = 'correct horse battery staple';
const JSON_HEADERS = { 'content-type': 'application/json' };
const UUID = '3f2b8c1e-9d4a-4b7e-8f1a-2c3d4e5f6a7b';

let db: Database;
let app: ReturnType<typeof createApp>;
let cookie: string;
let orgId: string;

beforeEach(async () => {
  const created = createDatabase(':memory:');
  await migrate(created.client);
  db = created.db;
  app = createApp({ db });

  const signup = await app.request('/api/auth/signup', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ email: 'owner@example.com', name: 'Owner', password: PASSWORD }),
  });
  cookie = (signup.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const org = await call('POST', '/api/orgs', { name: 'Workshop', type: 'home' });
  orgId = ((await org.json()) as { organization: { id: string } }).organization.id;
});

function call(method: string, path: string, body?: unknown, raw?: string): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: { ...JSON_HEADERS, cookie },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    })
  );
}

const collection = (name: string, id?: string) => `/api/orgs/${orgId}/${name}${id ? `/${id}` : ''}`;

async function expectRefused(res: Response, status = 400): Promise<void> {
  expect(res.status).toBe(status);
  const body = (await res.json()) as { error: string };
  expect(body.error).toMatch(/not valid|At most/);
}

async function createItem(id = 'item-1', extra: Record<string, unknown> = {}) {
  const res = await call('POST', collection('items'), { id, name: 'Trumpet', ...extra });
  expect(res.status).toBe(201);
}

async function itemRow(id = 'item-1') {
  const [row] = await db.select().from(items).where(eq(items.id, id));
  return row;
}

describe('PATCH validation', () => {
  const attacks: Array<[string, Record<string, unknown>]> = [
    ['negative quantity', { quantity: -5 }],
    ['non-integer quantity', { quantity: 1.5 }],
    ['invalid enum', { condition: 'PRISTINE' }],
    ['5000-char name', { name: 'x'.repeat(5000) }],
    ['only unknown columns', { notAColumn: 'x' }],
    ['empty update', {}],
    ['only id', { id: 'other-id' }],
    ['only organizationId', { organizationId: 'someone-else' }],
  ];

  it.each(attacks)('refuses %s and changes nothing', async (_label, body) => {
    await createItem();
    const before = await itemRow();

    await expectRefused(await call('PATCH', collection('items', 'item-1'), body));

    expect(await itemRow()).toEqual(before);
  });

  it('refuses a __proto__ key with nothing else as a 400, not a 500', async () => {
    await createItem();
    const before = await itemRow();

    const res = await call(
      'PATCH',
      collection('items', 'item-1'),
      undefined,
      '{"__proto__":{"x":1}}'
    );

    await expectRefused(res);
    expect(await itemRow()).toEqual(before);
  });

  it('refuses a body that is not an object', async () => {
    await createItem();
    await expectRefused(await call('PATCH', collection('items', 'item-1'), undefined, '[1,2]'));
    await expectRefused(await call('PATCH', collection('items', 'item-1'), undefined, 'nope'));
  });

  it('applies a valid partial update without resetting defaulted fields', async () => {
    await createItem('item-1', { condition: 'POOR', quantity: 3, isArchived: true });

    const res = await call('PATCH', collection('items', 'item-1'), { name: 'Cornet' });

    expect(res.status).toBe(200);
    const row = await itemRow();
    expect(row).toMatchObject({ name: 'Cornet', condition: 'POOR', quantity: 3, isArchived: true });
  });

  it('strips unknown keys, id and organizationId but keeps the valid change', async () => {
    await createItem();

    const res = await call(
      'PATCH',
      collection('items', 'item-1'),
      undefined,
      `{"__proto__":{"x":1},"bogus":1,"id":"moved","organizationId":"theirs","quantity":7}`
    );

    expect(res.status).toBe(200);
    const row = await itemRow();
    expect(row).toMatchObject({ id: 'item-1', organizationId: orgId, quantity: 7 });
    expect(await itemRow('moved')).toBeUndefined();
  });

  it('refuses an itemEvent repointed at a nonexistent item with 400', async () => {
    await createItem();
    const event = { id: 'ev-1', itemId: 'item-1', type: 'NOTE', occurredAt: '2026-01-01' };
    expect((await call('POST', collection('item-events'), event)).status).toBe(201);

    await expectRefused(
      await call('PATCH', collection('item-events', 'ev-1'), { itemId: 'ghost' })
    );

    const [row] = await db.select().from(itemEvents).where(eq(itemEvents.id, 'ev-1'));
    expect(row?.itemId).toBe('item-1');
  });

  it('serialises gear specs on PATCH and leaves them alone when absent', async () => {
    const profile = {
      id: 'gp-1',
      brand: 'Bach',
      model: '180',
      specs: [{ label: 'Bore', value: 'ML' }],
    };
    expect((await call('POST', collection('gear-profiles'), profile)).status).toBe(201);

    expect(
      (await call('PATCH', collection('gear-profiles', 'gp-1'), { model: '180S' })).status
    ).toBe(200);
    let [row] = await db.select().from(gearProfiles).where(eq(gearProfiles.id, 'gp-1'));
    expect(JSON.parse(row?.specs ?? '')).toEqual([{ label: 'Bore', value: 'ML' }]);

    const specs = [{ label: 'Bell', value: '5"' }];
    expect((await call('PATCH', collection('gear-profiles', 'gp-1'), { specs })).status).toBe(200);
    [row] = await db.select().from(gearProfiles).where(eq(gearProfiles.id, 'gp-1'));
    expect(JSON.parse(row?.specs ?? '')).toEqual(specs);
  });
});

describe('POST constraint failures', () => {
  it('refuses an itemEvent for a nonexistent item with 400 and writes nothing', async () => {
    const event = { id: 'ev-1', itemId: 'ghost', type: 'NOTE', occurredAt: '2026-01-01' };

    await expectRefused(await call('POST', collection('item-events'), event));

    expect(await db.select().from(itemEvents)).toHaveLength(0);
  });

  it('strips __proto__ and unknown columns on create', async () => {
    const raw = '{"__proto__":{"x":1},"bogus":1,"id":"item-9","name":"Tuba"}';

    const res = await call('POST', collection('items'), undefined, raw);

    expect(res.status).toBe(201);
    expect((await itemRow('item-9'))?.name).toBe('Tuba');
  });
});

describe('record ids', () => {
  it.each(['../../auth', '..', 'a/b', 'a b', 'x'.repeat(65), '', '%2e%2e', 'a.b'])(
    'refuses id %j on POST and PUT',
    async (id) => {
      await expectRefused(await call('POST', collection('items'), { id, name: 'Trumpet' }));
      await expectRefused(
        await call('PUT', collection('items'), { rows: [{ id, name: 'Trumpet' }] })
      );
      expect(await db.select().from(items)).toHaveLength(0);
    }
  );

  it.each([UUID, 'item-1', 'abc_DEF-123', 'x'.repeat(64)])('accepts id %s', async (id) => {
    expect((await call('POST', collection('items'), { id, name: 'Trumpet' })).status).toBe(201);
    expect((await itemRow(id))?.id).toBe(id);
  });

  it('still mints a UUID when no id is sent', async () => {
    const res = await call('POST', collection('items'), { name: 'Trumpet' });
    const { row } = (await res.json()) as { row: { id: string } };
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('URL fields', () => {
  const bad = [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ftp://x.test/a',
    'not a url',
  ];
  const good = ['https://example.com/manual.pdf', 'http://example.com/p', ''];

  it.each(bad)('refuses gear profile URL %s', async (url) => {
    for (const field of ['manualUrl', 'partsUrl', 'productUrl']) {
      const profile = { brand: 'Bach', model: '180', [field]: url };
      await expectRefused(await call('POST', collection('gear-profiles'), profile));
    }
    expect(await db.select().from(gearProfiles)).toHaveLength(0);
  });

  it.each(good)('accepts gear profile URL %j', async (url) => {
    const profile = { id: 'gp-1', brand: 'Bach', model: '180', manualUrl: url };
    expect((await call('POST', collection('gear-profiles'), profile)).status).toBe(201);
  });

  it('refuses a javascript: URL on PATCH too', async () => {
    const profile = { id: 'gp-1', brand: 'Bach', model: '180', manualUrl: 'https://example.com' };
    expect((await call('POST', collection('gear-profiles'), profile)).status).toBe(201);

    const res = await call('PATCH', collection('gear-profiles', 'gp-1'), { manualUrl: bad[0] });

    await expectRefused(res);
    const [row] = await db.select().from(gearProfiles).where(eq(gearProfiles.id, 'gp-1'));
    expect(row?.manualUrl).toBe('https://example.com');
  });

  it('applies the same rule to wishlist and price-watch URLs', async () => {
    await expectRefused(await call('POST', collection('wishlist'), { name: 'Mute', url: bad[0] }));
    const wish = await call('POST', collection('wishlist'), {
      id: 'w-1',
      name: 'Mute',
      url: good[0],
    });
    expect(wish.status).toBe(201);

    const price = { wishlistEntryId: 'w-1', amount: 10, observedAt: '2026-01-01' };
    await expectRefused(await call('POST', collection('prices'), { ...price, url: bad[1] }));
    expect((await call('POST', collection('prices'), { ...price, url: good[0] })).status).toBe(201);
    expect(await db.select().from(wishlistEntries)).toHaveLength(1);
  });
});

describe('photo and document file URLs', () => {
  const photo = (fileUrl: string) => ({ itemId: 'item-1', fileUrl, takenAt: '2026-01-01' });

  it.each([
    'https://tracker.example/pixel.png',
    'http://x.test/a.jpg',
    'data:image/svg+xml;base64,AAA',
    'data:text/html;base64,AAA',
    'blob:https://x/y',
  ])('refuses photo fileUrl %s', async (fileUrl) => {
    await createItem();
    await expectRefused(await call('POST', collection('photos'), photo(fileUrl)));
    expect(await db.select().from(photos)).toHaveLength(0);
  });

  it.each(['png', 'jpeg', 'webp', 'gif', 'heic'])('accepts a data:image/%s photo', async (type) => {
    await createItem();
    const res = await call('POST', collection('photos'), photo(`data:image/${type};base64,AAA`));
    expect(res.status).toBe(201);
  });

  it('accepts a PDF receipt and refuses a remote document', async () => {
    const doc = (fileUrl: string) => ({ fileName: 'r.pdf', fileUrl, uploadedAt: '2026-01-01' });
    expect(
      (await call('POST', collection('documents'), doc('data:application/pdf;base64,AA'))).status
    ).toBe(201);
    await expectRefused(await call('POST', collection('documents'), doc('https://x.test/r.pdf')));
  });
});

describe('PUT whole-collection replace', () => {
  const rowsOf = (count: number, prefix = 'r') =>
    Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}`, name: `Item ${i}` }));

  it('replaces a large but valid set (chunked under the SQLite variable limit)', async () => {
    await createItem('old-1');

    const res = await call('PUT', collection('items'), { rows: rowsOf(5000) });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, count: 5000 });
    expect(await db.select().from(items)).toHaveLength(5000);
    expect(await itemRow('old-1')).toBeUndefined();
  });

  it(`refuses more than ${MAX_REPLACE_ROWS} rows with 413 and keeps the old rows`, async () => {
    await createItem('old-1');

    const res = await call('PUT', collection('items'), { rows: rowsOf(MAX_REPLACE_ROWS + 1) });

    await expectRefused(res, 413);
    expect((await db.select().from(items)).map((row) => row.id)).toEqual(['old-1']);
  });

  it('rolls back the delete when an insert fails part-way', async () => {
    await createItem();
    const good = { id: 'ev-1', itemId: 'item-1', type: 'NOTE', occurredAt: '2026-01-01' };
    expect((await call('POST', collection('item-events'), good)).status).toBe(201);
    const filler = Array.from({ length: 450 }, (_, i) => ({ ...good, id: `ev-new-${i}` }));

    // The broken row sits in the third chunk, after two chunks were inserted.
    const res = await call('PUT', collection('item-events'), {
      rows: [...filler, { ...good, id: 'ev-bad', itemId: 'ghost' }],
    });

    await expectRefused(res);
    expect((await db.select().from(itemEvents)).map((row) => row.id)).toEqual(['ev-1']);
  });

  it('keeps the history of every item that stays in the list', async () => {
    await createItem('a');
    await createItem('b');
    await createItem('gone');
    for (const itemId of ['a', 'b', 'gone']) {
      const event = { id: `ev-${itemId}`, itemId, type: 'NOTE', occurredAt: '2026-01-01' };
      expect((await call('POST', collection('item-events'), event)).status).toBe(201);
    }

    const res = await call('PUT', collection('items'), {
      rows: [
        { id: 'a', name: 'Renamed' },
        { id: 'b', name: 'Trumpet' },
        { id: 'new', name: 'Added' },
      ],
    });

    expect(res.status).toBe(200);
    expect((await itemRow('a'))?.name).toBe('Renamed');
    expect((await db.select().from(items)).map((row) => row.id).sort()).toEqual(['a', 'b', 'new']);
    // Only the item that left the list takes its history with it.
    expect((await db.select().from(itemEvents)).map((row) => row.id).sort()).toEqual([
      'ev-a',
      'ev-b',
    ]);
  });

  it('clears a field the replacing row leaves out', async () => {
    await call('POST', collection('items'), { id: 'a', name: 'Trumpet', brand: 'Yamaha' });

    await call('PUT', collection('items'), { rows: [{ id: 'a', name: 'Trumpet' }] });

    expect((await itemRow('a'))?.brand).toBeNull();
  });

  it("refuses an id that belongs to another property, and leaves that property's row alone", async () => {
    await createItem('mine');
    const other = await call('POST', '/api/orgs', { name: 'Church', type: 'church' });
    const { organization } = (await other.json()) as { organization: { id: string } };
    const theirs = `/api/orgs/${organization.id}/items`;
    expect((await call('POST', theirs, { id: 'theirs', name: 'Organ' })).status).toBe(201);

    const res = await call('PUT', collection('items'), {
      rows: [{ id: 'theirs', name: 'Taken' }],
    });

    await expectRefused(res);
    expect(await itemRow('theirs')).toMatchObject({
      name: 'Organ',
      organizationId: organization.id,
    });
    // The refusal undoes the removal of our own row too.
    expect((await itemRow('mine'))?.name).toBe('Trumpet');
  });

  it('refuses an invalid row without touching the collection', async () => {
    await createItem();
    await expectRefused(
      await call('PUT', collection('items'), { rows: [{ name: 'x', quantity: -1 }] })
    );
    expect((await itemRow())?.name).toBe('Trumpet');
  });
});

describe('isConstraintError', () => {
  it('finds a SQLite constraint code on the error or any cause', () => {
    expect(isConstraintError({ code: 'SQLITE_CONSTRAINT_FOREIGNKEY' })).toBe(true);
    expect(isConstraintError(new Error('x', { cause: { code: 'SQLITE_CONSTRAINT' } }))).toBe(true);
    expect(isConstraintError(new Error('disk I/O'))).toBe(false);
    expect(isConstraintError({ code: 'SQLITE_BUSY' })).toBe(false);
    expect(isConstraintError(null)).toBe(false);
  });
});

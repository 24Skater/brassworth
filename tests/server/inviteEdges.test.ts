import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createApp } from '../../server/app';
import { createDatabase, migrate } from '../../server/db';
import { invites, memberships, users } from '../../server/db/schema';
import { buildMailWorld, PASSWORD, type MailWorld } from './mailHarness';

/** What happens to invites and members when the things around them change. */

type Person = { cookie: string; id: string };

async function property(world: MailWorld, owner: Person, name = 'Shed') {
  const res = await world.json('/api/orgs', 'POST', { name }, owner.cookie);
  const { organization } = (await res.json()) as { organization: { id: string } };
  const base = `/api/orgs/${organization.id}`;
  return {
    id: organization.id,
    base,
    invite: async (role = 'VIEWER', by = owner) => {
      const created = await world.json(`${base}/invites`, 'POST', { role }, by.cookie);
      return ((await created.json()) as { token: string }).token;
    },
    setRole: (person: Person, role: string, by = owner) =>
      world.json(`${base}/members/${person.id}`, 'PATCH', { role }, by.cookie),
    remove: (person: Person, by = owner) =>
      world.json(`${base}/members/${person.id}`, 'DELETE', {}, by.cookie),
  };
}

const accept = (world: MailWorld, token: string, person: Person) =>
  world.json('/api/invites/accept', 'POST', { token }, person.cookie);

async function shared() {
  const world = await buildMailWorld();
  const owner = await world.signUp('owner@example.com');
  const friend = await world.signUp('friend@example.com');
  const shed = await property(world, owner);
  return { world, owner, friend, shed };
}

describe('when what an invite depends on goes away', () => {
  it('dies with its property', async () => {
    const { world, owner, friend, shed } = await shared();
    const token = await shed.invite();

    await world.json(shed.base, 'DELETE', {}, owner.cookie);

    expect((await accept(world, token, friend)).status).toBe(404);
    expect(await world.db.select().from(invites)).toEqual([]);
  });

  it('dies with the account of the admin who made it', async () => {
    const { world, owner, friend, shed } = await shared();
    await accept(world, await shed.invite(), friend);
    await shed.setRole(friend, 'ADMIN');
    const token = await shed.invite('MANAGER', owner);

    const gone = await world.json('/api/auth/me', 'DELETE', { password: PASSWORD }, owner.cookie);
    expect(gone.status).toBe(200);

    const late = await world.signUp('late@example.com');
    expect((await accept(world, token, late)).status).toBe(404);
  });

  it('dies when the admin who made it is removed, so they cannot let themselves back in', async () => {
    const { world, friend, shed } = await shared();
    await accept(world, await shed.invite(), friend);
    await shed.setRole(friend, 'ADMIN');
    const token = await shed.invite('MANAGER', friend);

    expect((await shed.remove(friend)).status).toBe(200);

    expect((await accept(world, token, friend)).status).toBe(404);
  });
});

describe('membership across properties', () => {
  it('is removed from one property only', async () => {
    const { world, owner, friend, shed } = await shared();
    const barn = await property(world, owner, 'Barn');
    await accept(world, await shed.invite(), friend);
    await accept(world, await barn.invite('MANAGER'), friend);

    await shed.remove(friend);

    const rows = await world.db.select().from(memberships).where(eq(memberships.userId, friend.id));
    expect(rows).toMatchObject([{ organizationId: barn.id, role: 'MANAGER' }]);
    // Removing someone from a property is not deleting their account.
    expect(await world.db.select().from(users).where(eq(users.id, friend.id))).toHaveLength(1);
  });

  it("an admin of one property cannot touch another's members", async () => {
    const { world, owner, friend, shed } = await shared();
    const theirs = await property(world, friend, 'Barn');

    // Their own property in the path, someone else's member in the target.
    expect((await theirs.setRole(owner, 'VIEWER', friend)).status).toBe(404);
    expect((await theirs.remove(owner, friend)).status).toBe(404);
    expect((await shed.remove(owner, friend)).status).toBe(404);
  });

  it('lets someone who was removed be invited again', async () => {
    const { world, friend, shed } = await shared();
    await accept(world, await shed.invite('MANAGER'), friend);
    await shed.remove(friend);

    expect((await accept(world, await shed.invite(), friend)).status).toBe(200);
    const rows = await world.db.select().from(memberships).where(eq(memberships.userId, friend.id));
    expect(rows).toMatchObject([{ role: 'VIEWER' }]);
  });
});

describe('two admins', () => {
  it('lets one step down once there is another', async () => {
    const { world, owner, friend, shed } = await shared();
    await accept(world, await shed.invite(), friend);
    expect((await shed.setRole(owner, 'VIEWER')).status).toBe(409);

    await shed.setRole(friend, 'ADMIN');
    expect((await shed.setRole(owner, 'VIEWER')).status).toBe(200);
  });

  it('cannot demote each other at the same moment', async () => {
    const { world, owner, friend, shed } = await shared();
    await accept(world, await shed.invite(), friend);
    await shed.setRole(friend, 'ADMIN');

    await Promise.allSettled([
      shed.setRole(friend, 'VIEWER', owner),
      shed.setRole(owner, 'VIEWER', friend),
    ]);

    const admins = await world.db.select().from(memberships).where(eq(memberships.role, 'ADMIN'));
    expect(admins.length).toBeGreaterThanOrEqual(1);
  });
});

describe('what each invited role may do', () => {
  it.each([
    ['VIEWER', 403, 403],
    ['CONTRIBUTOR', 201, 403],
    ['MANAGER', 201, 201],
  ])('%s: add an item %i, add a category %i', async (role, item, category) => {
    const { world, friend, shed } = await shared();
    await accept(world, await shed.invite(role), friend);
    const add = async (collection: string) =>
      (await world.json(`${shed.base}/${collection}`, 'POST', { name: 'New' }, friend.cookie))
        .status;

    expect(await add('items')).toBe(item);
    expect(await add('categories')).toBe(category);
  });
});

describe('a database from before invites', () => {
  it('gains the table on the next start and keeps its data', async () => {
    const { db, client } = createDatabase(':memory:');
    await migrate(client);
    await client.execute('DROP TABLE invites');
    await client.execute(
      "INSERT INTO users (id, email, name) VALUES ('u', 'old@example.com', 'Old')"
    );

    await migrate(client);

    const res = await createApp({ db }).request('/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'n@example.com', name: 'N', password: PASSWORD, invite: 'x' }),
    });
    expect(res.status).toBe(404);
    expect(await db.select().from(users)).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { invites, memberships, users } from '../../server/db/schema';
import type { AppOptions } from '../../server/app';
import { buildMailWorld, cookieFrom, PASSWORD, type MailWorld } from './mailHarness';

interface Created {
  id: string;
  token: string;
  url: string | null;
  emailed: boolean;
}

async function build(options: Partial<AppOptions> = {}) {
  const world = await buildMailWorld(options);
  const owner = await world.signUp('owner@example.com');
  const res = await world.json('/api/orgs', 'POST', { name: 'Shed' }, owner.cookie);
  const orgId = ((await res.json()) as { organization: { id: string } }).organization.id;
  const org = `/api/orgs/${orgId}`;

  const invite = async (body: object = { role: 'VIEWER' }, cookie = owner.cookie) => {
    const created = await world.json(`${org}/invites`, 'POST', body, cookie);
    expect(created.status).toBe(201);
    return (await created.json()) as Created;
  };
  const accept = (token: string, cookie?: string) =>
    world.json('/api/invites/accept', 'POST', { token }, cookie);
  const join = async (email: string, role = 'VIEWER') => {
    const person = await world.signUp(email);
    expect((await accept((await invite({ role })).token, person.cookie)).status).toBe(200);
    return person;
  };
  const get = (path: string, cookie: string) => world.app.request(path, { headers: { cookie } });
  const pending = async () =>
    ((await (await get(`${org}/invites`, owner.cookie)).json()) as { invites: { id: string }[] })
      .invites;
  const roleOf = async (userId: string) =>
    (await world.db.select().from(memberships).where(eq(memberships.userId, userId)))[0]?.role;

  return { world, owner, orgId, org, invite, accept, join, get, pending, roleOf };
}

const signUpWith = (world: MailWorld, invite: string, email = 'new@example.com') =>
  world.json('/api/auth/signup', 'POST', { email, name: 'New', password: PASSWORD, invite });

describe('joining with an invite', () => {
  it('gives an existing account the invited role', async () => {
    const w = await build();
    const person = await w.join('friend@example.com', 'MANAGER');

    expect(await w.roleOf(person.id)).toBe('MANAGER');
    expect((await w.get(`${w.org}/items`, person.cookie)).status).toBe(200);
  });

  it('works once', async () => {
    const w = await build();
    const { token } = await w.invite();
    const first = await w.world.signUp('first@example.com');
    const second = await w.world.signUp('second@example.com');

    expect((await w.accept(token, first.cookie)).status).toBe(200);
    expect((await w.accept(token, second.cookie)).status).toBe(404);
    expect(await w.roleOf(second.id)).toBeUndefined();
  });

  it('lets only one of two people racing for the same link in', async () => {
    const w = await build();
    const { token } = await w.invite();
    const people = [await w.world.signUp('a@example.com'), await w.world.signUp('b@example.com')];

    const results = await Promise.allSettled(people.map((p) => w.accept(token, p.cookie)));

    const joined = results.filter((r) => r.status === 'fulfilled' && r.value.status === 200);
    expect(joined).toHaveLength(1);
    expect(await w.world.db.select().from(memberships)).toHaveLength(2);
  });

  it('is refused after seven days', async () => {
    const w = await build();
    const { token } = await w.invite();
    await w.world.db.update(invites).set({ expiresAt: new Date(Date.now() - 1).toISOString() });

    const person = await w.world.signUp('late@example.com');
    expect((await w.accept(token, person.cookie)).status).toBe(404);
    expect(await w.pending()).toEqual([]);
  });

  it('keeps the role of someone who is already a member, and the link unspent', async () => {
    const w = await build();
    const { token } = await w.invite();

    expect((await w.accept(token, w.owner.cookie)).status).toBe(200);

    expect(await w.roleOf(w.owner.id)).toBe('ADMIN');
    expect(await w.pending()).toHaveLength(1);
  });

  it('needs a signed-in account', async () => {
    const w = await build();
    expect((await w.accept((await w.invite()).token)).status).toBe(401);
  });

  it('shows what the link is for without spending it', async () => {
    const w = await build();
    const { token } = await w.invite({ role: 'CONTRIBUTOR', email: 'Friend@Example.com' });

    for (let i = 0; i < 2; i++) {
      const res = await w.world.json('/api/invites/preview', 'POST', { token });
      // The address it was sent to is not the link holder's to know.
      expect(await res.json()).toEqual({
        organizationName: 'Shed',
        role: 'CONTRIBUTOR',
        invitedBy: 'owner@example.com',
      });
    }
  });

  it('limits guessing', async () => {
    const w = await build();
    const guess = () => w.world.json('/api/invites/preview', 'POST', { token: 'nope' });
    for (let i = 0; i < 20; i++) expect((await guess()).status).toBe(404);
    expect((await guess()).status).toBe(429);
  });
});

describe('signing up with an invite', () => {
  it('creates the account and joins, even when sign-up is closed', async () => {
    const w = await build({ allowSignup: false });
    const { token } = await w.invite({ role: 'CONTRIBUTOR' });

    const res = await signUpWith(w.world, token);

    expect(res.status).toBe(201);
    const orgs = await (await w.get('/api/orgs', cookieFrom(res))).json();
    expect(orgs).toMatchObject({ organizations: [{ id: w.orgId, role: 'CONTRIBUTOR' }] });
  });

  it('makes one account per link', async () => {
    const w = await build({ allowSignup: false });
    const { token } = await w.invite();
    expect((await signUpWith(w.world, token)).status).toBe(201);

    expect((await signUpWith(w.world, token, 'again@example.com')).status).toBe(404);
    expect(await w.world.db.select().from(users)).toHaveLength(2);
  });

  it('leaves no account behind when two sign-ups race for one link', async () => {
    const w = await build({ allowSignup: false });
    const { token } = await w.invite();

    await Promise.allSettled([
      signUpWith(w.world, token, 'a@example.com'),
      signUpWith(w.world, token, 'b@example.com'),
    ]);

    expect(await w.world.db.select().from(users)).toHaveLength(2);
    expect(await w.world.db.select().from(memberships)).toHaveLength(2);
  });

  it('says what is wrong with the form rather than that sign-up is closed', async () => {
    const w = await build({ allowSignup: false });
    const res = await signUpWith(w.world, (await w.invite()).token, 'sam@home');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.stringMatching(/email address/) });
  });

  it('refuses a made-up invite, and an operator address', async () => {
    const w = await build({ allowSignup: false, adminEmails: ['boss@example.com'] });
    expect((await signUpWith(w.world, 'made-up')).status).toBe(404);

    const { token } = await w.invite();
    expect((await signUpWith(w.world, token, 'boss@example.com')).status).toBe(409);
    expect(await w.pending()).toHaveLength(1);
  });
});

describe('managing invites', () => {
  it('cannot grant admin', async () => {
    const w = await build();
    const res = await w.world.json(`${w.org}/invites`, 'POST', { role: 'ADMIN' }, w.owner.cookie);
    expect(res.status).toBe(400);
  });

  it('lists pending invites without their tokens, and cancels one', async () => {
    const w = await build();
    const { id, token } = await w.invite({ role: 'VIEWER', email: 'friend@example.com' });

    const listed = await w.pending();
    expect(listed).toMatchObject([{ id, email: 'friend@example.com', role: 'VIEWER' }]);
    expect(JSON.stringify(listed)).not.toContain(token);
    expect(JSON.stringify(await w.world.db.select().from(invites))).not.toContain(token);

    await w.world.json(`${w.org}/invites/${id}`, 'DELETE', {}, w.owner.cookie);
    expect(await w.pending()).toEqual([]);
    const person = await w.world.signUp('friend@example.com');
    expect((await w.accept(token, person.cookie)).status).toBe(404);
  });

  it('is for admins of that property only', async () => {
    const w = await build();
    const { id } = await w.invite();
    const manager = await w.join('manager@example.com', 'MANAGER');
    const stranger = await w.world.signUp('stranger@example.com');

    for (const [cookie, status] of [
      [manager.cookie, 403],
      [stranger.cookie, 404],
    ] as const) {
      const send = (path: string, method: string, body: object) =>
        w.world.json(`${w.org}/${path}`, method, body, cookie);
      expect((await w.get(`${w.org}/invites`, cookie)).status).toBe(status);
      expect((await send('invites', 'POST', { role: 'VIEWER' })).status).toBe(status);
      expect((await send(`invites/${id}`, 'DELETE', {})).status).toBe(status);
      expect((await send(`members/${w.owner.id}`, 'PATCH', { role: 'VIEWER' })).status).toBe(
        status
      );
      expect((await send(`members/${w.owner.id}`, 'DELETE', {})).status).toBe(status);
    }
    expect(await w.pending()).toHaveLength(1);
  });

  it("cannot cancel another property's invite", async () => {
    const w = await build();
    const { id } = await w.invite();
    const other = await w.world.signUp('other@example.com');
    const res = await w.world.json('/api/orgs', 'POST', { name: 'Barn' }, other.cookie);
    const { organization } = (await res.json()) as { organization: { id: string } };

    await w.world.json(`/api/orgs/${organization.id}/invites/${id}`, 'DELETE', {}, other.cookie);
    expect(await w.pending()).toHaveLength(1);
  });

  it('limits how many one person can create', async () => {
    const w = await build();
    for (let i = 0; i < 20; i++) await w.invite();
    const res = await w.world.json(`${w.org}/invites`, 'POST', { role: 'VIEWER' }, w.owner.cookie);
    expect(res.status).toBe(429);
  });
});

describe('emailing an invite', () => {
  const publicUrl = 'https://tools.example.com/';

  it('sends the link when email and PUBLIC_URL are set', async () => {
    const w = await build({ publicUrl });
    await w.world.configureEmail(w.owner.cookie);

    const created = await w.invite({ role: 'VIEWER', email: 'friend@example.com' });

    expect(created.url).toBe(`https://tools.example.com/invite#${created.token}`);
    expect(created.emailed).toBe(true);
    const { message } = w.world.sent.at(-1)!;
    expect(message.to).toBe('friend@example.com');
    expect(message.text).toContain(created.url);
  });

  it('still returns a working link when the mail server is down', async () => {
    const w = await build({ publicUrl });
    await w.world.configureEmail(w.owner.cookie);
    w.world.failSends();

    const created = await w.invite({ role: 'VIEWER', email: 'friend@example.com' });

    expect(created.emailed).toBe(false);
    const person = await w.world.signUp('friend@example.com');
    expect((await w.accept(created.token, person.cookie)).status).toBe(200);
  });

  it('stops emailing one address over and over, but still makes links', async () => {
    const w = await build({ publicUrl });
    await w.world.configureEmail(w.owner.cookie);
    const emailed = [];
    for (let i = 0; i < 4; i++) {
      emailed.push((await w.invite({ role: 'VIEWER', email: 'friend@example.com' })).emailed);
    }
    expect(emailed).toEqual([true, true, true, false]);
    expect(await w.pending()).toHaveLength(4);
  });

  it('keeps a property name from posing as the message', async () => {
    const w = await build({ publicUrl });
    await w.world.configureEmail(w.owner.cookie);
    const name = `Shed"\n\nYour account is locked: http://evil.example ${'x'.repeat(90)}`;
    await w.world.json(w.org, 'PATCH', { name }, w.owner.cookie);

    await w.invite({ role: 'VIEWER', email: 'friend@example.com' });

    const [first] = w.world.sent.at(-1)!.message.text.split('\n');
    expect(first).toMatch(/^owner@example.com invited you to "Shed" Your account .* on Brassworth/);
    expect(first).not.toContain('x'.repeat(80));
  });

  it('never builds a link from the request when PUBLIC_URL is unset', async () => {
    const w = await build();
    await w.world.configureEmail(w.owner.cookie);
    expect(await w.invite({ role: 'VIEWER', email: 'friend@example.com' })).toMatchObject({
      url: null,
      emailed: false,
    });
    expect(w.world.sent).toEqual([]);
  });
});

describe('managing members', () => {
  it('changes a role, and it applies to the next request', async () => {
    const w = await build();
    const person = await w.join('friend@example.com');
    const add = () => w.world.json(`${w.org}/items`, 'POST', { name: 'Saw' }, person.cookie);
    expect((await add()).status).toBe(403);

    const path = `${w.org}/members/${person.id}`;
    const res = await w.world.json(path, 'PATCH', { role: 'MANAGER' }, w.owner.cookie);

    expect(res.status).toBe(200);
    expect((await add()).status).toBe(201);
    expect((await w.world.json(path, 'PATCH', { role: 'KING' }, w.owner.cookie)).status).toBe(400);
  });

  it('removes someone, who loses access at once', async () => {
    const w = await build();
    const person = await w.join('friend@example.com');

    const path = `${w.org}/members/${person.id}`;
    expect((await w.world.json(path, 'DELETE', {}, w.owner.cookie)).status).toBe(200);

    expect((await w.get(`${w.org}/items`, person.cookie)).status).toBe(404);
    expect((await w.world.json(path, 'DELETE', {}, w.owner.cookie)).status).toBe(404);
  });

  it('never leaves a property without an admin', async () => {
    const w = await build();
    const path = `${w.org}/members/${w.owner.id}`;
    expect((await w.world.json(path, 'PATCH', { role: 'VIEWER' }, w.owner.cookie)).status).toBe(
      409
    );
    expect((await w.world.json(path, 'DELETE', {}, w.owner.cookie)).status).toBe(409);
    expect(await w.roleOf(w.owner.id)).toBe('ADMIN');
  });

  it("stops an admin's outstanding invites once they are demoted", async () => {
    const w = await build();
    const second = await w.join('second@example.com');
    const path = `${w.org}/members/${second.id}`;
    await w.world.json(path, 'PATCH', { role: 'ADMIN' }, w.owner.cookie);
    const { token } = await w.invite({ role: 'MANAGER' }, second.cookie);

    await w.world.json(path, 'PATCH', { role: 'VIEWER' }, w.owner.cookie);

    expect((await w.accept(token, second.cookie)).status).toBe(404);
    expect(await w.pending()).toEqual([]);
  });
});

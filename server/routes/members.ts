import type { Hono } from 'hono';
import { and, eq, gt, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AppEnv } from '../app';
import type { Database } from '../db';
import type { AuthRouteDeps } from './email';
import {
  AccessError,
  isRole,
  requireOrgAccess,
  type MembershipLookup,
  type Role,
} from '../auth/access';
import { MINUTE, RateLimiter } from '../auth/rateLimit';
import { describeMailError } from '../email/notices';
import { invites, memberships, organizations, userRoles, users } from '../db/schema';

const INVITE_TTL_MS = 7 * 24 * 60 * MINUTE;
export const INVALID_INVITE =
  'That invite link has been used, was cancelled, or has expired. Ask for a new one.';

// Never ADMIN: whoever holds a link can use it, so a leaked one must not hand over
// the property. Someone who has joined can be made an admin.
const inviteInput = z.object({
  role: z.enum(['MANAGER', 'CONTRIBUTOR', 'VIEWER']),
  email: z.string().trim().toLowerCase().max(320).email().optional(),
});
const roleInput = z.object({ role: z.enum(['ADMIN', 'MANAGER', 'CONTRIBUTOR', 'VIEWER']) });
const tokenInput = z.object({ token: z.string().min(1).max(200) });

const oneLine = (text: string) => text.replace(/\s+/g, ' ').slice(0, 80);
const hashInviteToken = (token: string) => createHash('sha256').update(token).digest('hex');

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
type Reader = Pick<Database, 'select'>;

/** Unused, unexpired, and from someone who is still an admin of the property. */
const pendingInvites = (db: Reader) =>
  db
    .select({
      id: invites.id,
      organizationId: invites.organizationId,
      organizationName: organizations.name,
      role: invites.role,
      email: invites.email,
      invitedBy: users.name,
      expiresAt: invites.expiresAt,
    })
    .from(invites)
    .innerJoin(organizations, eq(organizations.id, invites.organizationId))
    .innerJoin(users, eq(users.id, invites.invitedBy))
    .innerJoin(
      memberships,
      and(
        eq(memberships.userId, invites.invitedBy),
        eq(memberships.organizationId, invites.organizationId),
        eq(memberships.role, 'ADMIN')
      )
    );

const isPending = () =>
  and(isNull(invites.usedAt), gt(invites.expiresAt, new Date().toISOString()));

export async function findInvite(db: Reader, token: string) {
  const [invite] = await pendingInvites(db)
    .where(and(eq(invites.tokenHash, hashInviteToken(token)), isPending()))
    .limit(1);
  return invite ?? null;
}

/**
 * Spend an invite and add the person, in the caller's transaction. Null when the
 * link is no longer good. Someone who is already a member keeps their role, and
 * the link stays unspent for the person it was meant for.
 */
export async function acceptInvite(tx: Transaction, token: string, userId: string) {
  const invite = await findInvite(tx, token);
  if (!invite) return null;

  const [member] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(eq(memberships.userId, userId), eq(memberships.organizationId, invite.organizationId))
    )
    .limit(1);
  if (!member) {
    await tx
      .update(invites)
      .set({ usedAt: new Date().toISOString() })
      .where(eq(invites.id, invite.id));
    await tx.insert(memberships).values({
      id: randomUUID(),
      userId,
      organizationId: invite.organizationId,
      role: invite.role,
    });
  }
  return { organizationId: invite.organizationId, organizationName: invite.organizationName };
}

/** Refuse a change that would leave the property with nobody able to manage it. */
async function requireAnotherAdmin(tx: Transaction, orgId: string, userId: string): Promise<void> {
  const [other] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.organizationId, orgId),
        eq(memberships.role, 'ADMIN'),
        ne(memberships.userId, userId)
      )
    )
    .limit(1);
  if (!other) {
    throw new AccessError(409, 'A property needs an admin. Make someone else an admin first.');
  }
}

async function requireMember(tx: Transaction, orgId: string, userId: string): Promise<Role> {
  const [member] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)))
    .limit(1);
  if (!member || !isRole(member.role)) {
    throw new AccessError(404, 'That person is not a member of this property.');
  }
  return member.role;
}

export function registerMemberRoutes(
  app: Hono<AppEnv>,
  deps: AuthRouteDeps & { lookupRole: MembershipLookup }
): void {
  const { db, mail, lookupRole, logAuth, clientIp, rateLimited } = deps;
  const publicUrl = deps.publicUrl?.replace(/\/+$/, '') ?? null;
  const createLimiter = new RateLimiter(20, 60 * MINUTE);
  // The link comes back either way; past these it is only not emailed, so invites
  // cannot be used to flood someone through this server's mail account.
  const recipientLimiter = new RateLimiter(3, 60 * MINUTE);
  const mailIpLimiter = new RateLimiter(20, 60 * MINUTE);
  const badTokenLimiter = new RateLimiter(20, 15 * MINUTE);

  const emailInvite = async (to: string, url: string, property: string, inviter: string) => {
    try {
      await mail.send({
        to,
        subject: 'You are invited to a property on Brassworth',
        text: [
          // Names are the sender's to choose; on one line they cannot pass for the message.
          `${oneLine(inviter)} invited you to "${oneLine(property)}" on Brassworth, a home and tool inventory.`,
          '',
          'To join, open this link within 7 days. It works once:',
          '',
          url,
          '',
          'If you were not expecting this, ignore this email.',
        ].join('\n'),
      });
      return true;
    } catch (error) {
      // The link is still good to copy, so a mail failure must not lose it.
      console.warn('Could not email an invite:', describeMailError(error));
      return false;
    }
  };

  app.get('/api/orgs/:orgId/invites', async (c) => {
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageUsers');
    const rows = await pendingInvites(db).where(
      and(eq(invites.organizationId, orgId), isPending())
    );
    return c.json({ invites: rows });
  });

  app.post('/api/orgs/:orgId/invites', async (c) => {
    const orgId = c.req.param('orgId');
    const viewer = c.get('viewer');
    await requireOrgAccess(lookupRole, viewer?.id, orgId, 'canManageUsers');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);

    const parsed = inviteInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: 'Choose a role below Admin, and check the email address.' }, 400);
    }
    const wait = createLimiter.retryAfterMs(viewer.id);
    if (wait > 0) return rateLimited(c, wait, { userId: viewer.id });
    createLimiter.hit(viewer.id);

    const { role, email } = parsed.data;
    const token = randomBytes(32).toString('base64url');
    const id = randomUUID();
    await db.insert(invites).values({
      id,
      organizationId: orgId,
      role,
      email: email ?? null,
      invitedBy: viewer.id,
      tokenHash: hashInviteToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString(),
    });
    logAuth(c, 'invite_created', { userId: viewer.id });

    // After #, so the token stays out of server logs and Referer headers. Only ever
    // PUBLIC_URL: a Host header is the requester's to choose.
    const url = publicUrl ? `${publicUrl}/invite#${token}` : null;
    let emailed = false;
    const ip = clientIp(c);
    const mayEmail =
      email && !recipientLimiter.retryAfterMs(email) && !mailIpLimiter.retryAfterMs(ip);
    if (mayEmail && url && (await mail.configured())) {
      recipientLimiter.hit(email);
      mailIpLimiter.hit(ip);
      const [org] = await db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, orgId));
      emailed = await emailInvite(email, url, org?.name ?? 'a property', viewer.name);
    }
    return c.json({ id, token, url, emailed }, 201);
  });

  app.delete('/api/orgs/:orgId/invites/:id', async (c) => {
    const orgId = c.req.param('orgId');
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageUsers');
    await db
      .delete(invites)
      .where(and(eq(invites.id, c.req.param('id')), eq(invites.organizationId, orgId)));
    return c.json({ ok: true });
  });

  // POST, so the token is never in a URL the server sees. Looking spends nothing:
  // chat apps and mail scanners open links by themselves.
  app.post('/api/invites/preview', async (c) => {
    const ip = clientIp(c);
    const wait = badTokenLimiter.retryAfterMs(ip);
    if (wait > 0) return rateLimited(c, wait, {});

    const parsed = tokenInput.safeParse(await c.req.json().catch(() => null));
    const invite = parsed.success ? await findInvite(db, parsed.data.token) : null;
    if (!invite) {
      badTokenLimiter.hit(ip);
      return c.json({ error: INVALID_INVITE }, 404);
    }
    const { organizationName, role, invitedBy } = invite;
    return c.json({ organizationName, role, invitedBy });
  });

  app.post('/api/invites/accept', async (c) => {
    const viewer = c.get('viewer');
    if (!viewer) return c.json({ error: 'Sign in to continue.' }, 401);
    const wait = badTokenLimiter.retryAfterMs(viewer.id);
    if (wait > 0) return rateLimited(c, wait, { userId: viewer.id });

    const parsed = tokenInput.safeParse(await c.req.json().catch(() => null));
    const joined = parsed.success
      ? await db.transaction((tx) => acceptInvite(tx, parsed.data.token, viewer.id))
      : null;
    if (!joined) {
      badTokenLimiter.hit(viewer.id);
      return c.json({ error: INVALID_INVITE }, 404);
    }
    logAuth(c, 'invite_accepted', { userId: viewer.id });
    return c.json(joined);
  });

  app.patch('/api/orgs/:orgId/members/:userId', async (c) => {
    const { orgId, userId } = c.req.param();
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageUsers');
    const parsed = roleInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'That role is not valid.' }, 400);

    await db.transaction(async (tx) => {
      const current = await requireMember(tx, orgId, userId);
      if (current === 'ADMIN' && parsed.data.role !== 'ADMIN') {
        await requireAnotherAdmin(tx, orgId, userId);
      }
      await tx
        .update(memberships)
        .set({ role: parsed.data.role })
        .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
    });
    logAuth(c, 'member_role_changed', { userId, by: c.get('viewer')?.id });
    return c.json({ ok: true });
  });

  app.delete('/api/orgs/:orgId/members/:userId', async (c) => {
    const { orgId, userId } = c.req.param();
    await requireOrgAccess(lookupRole, c.get('viewer')?.id, orgId, 'canManageUsers');

    await db.transaction(async (tx) => {
      if ((await requireMember(tx, orgId, userId)) === 'ADMIN') {
        await requireAnotherAdmin(tx, orgId, userId);
      }
      await tx
        .delete(memberships)
        .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId)));
      await tx
        .delete(userRoles)
        .where(and(eq(userRoles.organizationId, orgId), eq(userRoles.userId, userId)));
    });
    logAuth(c, 'member_removed', { userId, by: c.get('viewer')?.id });
    return c.json({ ok: true });
  });
}

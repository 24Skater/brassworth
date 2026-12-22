import type { UserRole } from '@/types';
import { call } from '@/lib/email/api';

/** Calls for invites and members, which only exist on a server install. */

export type InviteRole = Exclude<UserRole, 'ADMIN'>;

export interface PendingInvite {
  id: string;
  role: InviteRole;
  email: string | null;
  invitedBy: string;
  expiresAt: string;
}

export interface CreatedInvite {
  id: string;
  token: string;
  /** The full link, when the server knows its public address. */
  url: string | null;
  emailed: boolean;
}

export interface InvitePreview {
  organizationName: string;
  role: InviteRole;
  invitedBy: string;
}

const post = <T>(path: string, body: unknown) =>
  call<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const listInvites = (orgId: string) =>
  call<{ invites: PendingInvite[] }>(`/api/orgs/${orgId}/invites`).then((body) => body.invites);

export const createInvite = (orgId: string, role: InviteRole, email?: string) =>
  post<CreatedInvite>(`/api/orgs/${orgId}/invites`, { role, email: email || undefined });

export const cancelInvite = (orgId: string, id: string) =>
  call<{ ok: true }>(`/api/orgs/${orgId}/invites/${id}`, { method: 'DELETE' });

export const previewInvite = (token: string) =>
  post<InvitePreview>('/api/invites/preview', { token });

export const acceptInvite = (token: string) =>
  post<{ organizationId: string; organizationName: string }>('/api/invites/accept', { token });

export const changeMemberRole = (orgId: string, userId: string, role: UserRole) =>
  call<{ ok: true }>(`/api/orgs/${orgId}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });

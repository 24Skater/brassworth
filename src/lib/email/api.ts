/** Calls for email settings and password reset, which only exist on a server install. */

const apiBase = import.meta.env.VITE_API_BASE_URL ?? '';

export class EmailApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
    });
  } catch {
    throw new EmailApiError(0, 'Could not reach the server.');
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    throw new EmailApiError(response.status, body?.error ?? 'The server rejected that request.');
  }
  return body as T;
}

export interface EmailSettingsView {
  provider: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  hasPassword: boolean;
  fromAddress: string;
  fromName: string;
  updatedAt: string;
}

export interface EmailSettingsInput {
  provider: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  /** Empty keeps the saved password. */
  password: string;
  fromAddress: string;
  fromName: string;
}

export const getEmailSettings = () =>
  call<{ settings: EmailSettingsView | null }>('/api/admin/email').then((body) => body.settings);

export const saveEmailSettings = (input: EmailSettingsInput, currentPassword: string) =>
  call<{ ok: true }>('/api/admin/email', {
    method: 'PUT',
    body: JSON.stringify({ ...input, currentPassword }),
  });

export const sendTestEmail = (currentPassword: string) =>
  call<{ ok: true; sentTo: string }>('/api/admin/email/test', {
    method: 'POST',
    body: JSON.stringify({ currentPassword }),
  });

export const getAuthConfig = () =>
  call<{ signupOpen: boolean; passwordResetByEmail?: boolean }>('/api/auth/config');

export const requestPasswordReset = (email: string) =>
  call<{ ok: true; message: string }>('/api/auth/forgot', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });

export const resetPassword = (token: string, password: string) =>
  call<{ ok: true }>('/api/auth/reset', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });

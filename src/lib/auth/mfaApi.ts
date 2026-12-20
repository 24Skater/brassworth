/**
 * Two-step sign-in settings on a Brassworth server. Server accounts only, so
 * these are plain calls rather than part of AuthProviderInterface, which the
 * browser-only tier would have to stub.
 */

const apiBase = import.meta.env.VITE_API_BASE_URL ?? '';

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('Could not reach the server.');
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? 'The server rejected that request.');
  return data;
}

export interface MfaSetup {
  secret: string;
  otpauthUrl: string;
}

export const startMfaSetup = () => post<MfaSetup>('/api/auth/mfa/setup', {});

export const enableMfa = (password: string, code: string) =>
  post<{ backupCodes: string[] }>('/api/auth/mfa/enable', { password, code });

export const disableMfa = (password: string, code: string) =>
  post<{ ok: true }>('/api/auth/mfa/disable', { password, code });

export const regenerateBackupCodes = (password: string, code: string) =>
  post<{ backupCodes: string[] }>('/api/auth/mfa/backup-codes', { password, code });

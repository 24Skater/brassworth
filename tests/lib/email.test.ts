import { describe, it, expect, vi, afterEach } from 'vitest';
import { EMAIL_PRESETS, M365_NOTE, presetById } from '@/lib/email/presets';
import {
  EmailApiError,
  getAuthConfig,
  requestPasswordReset,
  saveEmailSettings,
} from '@/lib/email/api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('email presets', () => {
  it('have unique ids the server will accept', () => {
    const ids = EMAIL_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,40}$/);
  });

  it('cover the providers that were decided on, ending with Custom SMTP', () => {
    expect(EMAIL_PRESETS.map((preset) => preset.label)).toEqual([
      'Gmail',
      'Zoho Mail',
      'iCloud Mail',
      'Fastmail',
      'SendGrid',
      'Mailgun',
      'Postmark',
      'Amazon SES',
      'Brevo',
      'Resend',
      'Custom SMTP',
    ]);
  });

  it('pair implicit TLS with 465 and STARTTLS with 587', () => {
    for (const preset of EMAIL_PRESETS) {
      expect(preset.port === 465).toBe(preset.secure);
      expect([465, 587]).toContain(preset.port);
    }
  });

  it('have a hostname and help for every provider but Custom SMTP', () => {
    for (const preset of EMAIL_PRESETS.filter((p) => p.id !== 'custom')) {
      expect(preset.host).toMatch(/^[a-z0-9.-]+\.[a-z]+$/);
      expect(preset.help.length).toBeGreaterThan(40);
    }
    expect(presetById('custom')?.host).toBe('');
  });

  it('tell Gmail users about app passwords, and SES users about the region', () => {
    expect(presetById('gmail')?.help).toMatch(/2-Step Verification.*app password/);
    expect(presetById('ses')?.help).toMatch(/region/);
  });

  it('point Microsoft users at a relay instead of offering a preset', () => {
    expect(EMAIL_PRESETS.some((p) => /outlook|office365|microsoft/i.test(p.host))).toBe(false);
    expect(M365_NOTE).toMatch(/SendGrid, Brevo or Resend/);
    expect(M365_NOTE).toMatch(/Custom SMTP/);
  });

  it('returns nothing for an unknown id', () => {
    expect(presetById('outlook')).toBeUndefined();
  });
});

describe('email api', () => {
  it('sends JSON with the session cookie', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, message: 'm' })));
    vi.stubGlobal('fetch', fetchMock);

    await requestPasswordReset('me@example.com');

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/forgot', {
      method: 'POST',
      body: JSON.stringify({ email: 'me@example.com' }),
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
    });
  });

  it('puts the confirming password beside the settings', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal('fetch', fetchMock);
    const input = {
      provider: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      username: 'me@gmail.com',
      password: '',
      fromAddress: 'me@gmail.com',
      fromName: 'Me',
    };

    await saveEmailSettings(input, 'login password');

    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ ...input, currentPassword: 'login password' });
  });

  it("raises the server's message and status", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Nope.' }), { status: 403 }))
    );
    const failure = await getAuthConfig().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(EmailApiError);
    expect(failure).toMatchObject({ status: 403, message: 'Nope.' });
  });

  it('falls back to a general message for a body that is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 502 }))
    );
    await expect(getAuthConfig()).rejects.toMatchObject({
      status: 502,
      message: 'The server rejected that request.',
    });
  });

  it('says the server could not be reached when the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    await expect(getAuthConfig()).rejects.toMatchObject({
      status: 0,
      message: 'Could not reach the server.',
    });
  });
});

import { describe, it, expect } from 'vitest';
import { base32Decode, totp } from '../../server/auth/totp';
import { buildMailWorld, PASSWORD, settle } from './mailHarness';

/** Turning two-step sign-in on or off emails the account holder. */

const START = Date.UTC(2026, 11, 20, 12, 0, 0);

async function setup() {
  let clock = START;
  const world = await buildMailWorld({ now: () => clock });
  const { cookie } = await world.signUp('owner@example.com');
  await world.configureEmail(cookie);

  const started = await world.json('/api/auth/mfa/setup', 'POST', {}, cookie);
  const { secret } = (await started.json()) as { secret: string };
  const codeNow = () => totp(base32Decode(secret), clock);
  const enable = await world.json(
    '/api/auth/mfa/enable',
    'POST',
    { password: PASSWORD, code: codeNow() },
    cookie
  );
  expect(enable.status).toBe(200);
  // A code is accepted once; the next one comes from the next 30-second step.
  clock += 30_000;
  return { world, cookie, codeNow };
}

const subjects = (world: Awaited<ReturnType<typeof buildMailWorld>>) =>
  world.sent.map((sent) => sent.message.subject);

describe('two-step sign-in notices', () => {
  it('emails the account when two-step sign-in is turned on', async () => {
    const { world } = await setup();
    await settle();
    expect(subjects(world)).toEqual(['Two-step sign-in is now on for your Brassworth account']);
    expect(world.sent[0]?.message.to).toBe('owner@example.com');
  });

  it('emails the account when two-step sign-in is turned off', async () => {
    const { world, cookie, codeNow } = await setup();
    const res = await world.json(
      '/api/auth/mfa/disable',
      'POST',
      { password: PASSWORD, code: codeNow() },
      cookie
    );
    expect(res.status).toBe(200);
    await settle();
    expect(subjects(world)).toContain(
      'Two-step sign-in was turned off for your Brassworth account'
    );
  });

  it('still turns it off when the notice cannot be sent', async () => {
    const { world, cookie, codeNow } = await setup();
    world.failSends();
    const res = await world.json(
      '/api/auth/mfa/disable',
      'POST',
      { password: PASSWORD, code: codeNow() },
      cookie
    );
    expect(res.status).toBe(200);
    await settle();
    const me = (await (
      await world.app.request('/api/auth/me', { headers: { cookie } })
    ).json()) as { user: { mfaEnabled: boolean } };
    expect(me.user.mfaEnabled).toBe(false);
  });
});

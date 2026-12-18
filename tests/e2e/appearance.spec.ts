import { test, expect, type Page } from '@playwright/test';
import { signUpWithProperty } from './helpers';

const primary = (page: Page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
  );

test.describe('Appearance', () => {
  test('a chosen palette survives a reload and resets to the default', async ({ page }) => {
    await signUpWithProperty(page, 'Palette Property');
    await page.goto('/settings');
    await page.getByRole('tab', { name: /appearance/i }).click();

    const defaultPrimary = await primary(page);
    await page.getByRole('button', { name: /harbor/i }).click();
    await expect(page.getByRole('button', { name: /harbor/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const harborPrimary = await primary(page);
    expect(harborPrimary).not.toBe(defaultPrimary);

    // Applied before the app renders, so it is there on a fresh load.
    await page.reload();
    expect(await primary(page)).toBe(harborPrimary);

    await page.getByRole('tab', { name: /appearance/i }).click();
    await page.getByRole('button', { name: /reset to default/i }).click();
    expect(await primary(page)).toBe(defaultPrimary);
  });
});

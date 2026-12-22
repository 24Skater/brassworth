import { test, expect } from '@playwright/test';
import { signUpWithProperty, TEST_PASSWORD, uniqueEmail } from '../e2e/helpers';

test('someone invited by link joins, and sees only what their role allows', async ({
  page,
  browser,
}) => {
  await signUpWithProperty(page, 'Shared Workshop');
  await page.goto('/users');
  await page.getByRole('button', { name: /invite someone/i }).click();
  await page.getByRole('button', { name: /create link/i }).click();
  const link = await page.getByLabel('Invite link').inputValue();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(/invites not used yet/i)).toBeVisible();

  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  await expect(friend.getByText('Join Shared Workshop')).toBeVisible();
  await expect(friend).toHaveURL(/\/invite$/);
  // Kept across a refresh, though it is gone from the address bar.
  await friend.reload();
  await friend.getByLabel('Name').fill('Sam Friend');
  await friend.getByLabel('Email').fill(uniqueEmail());
  await friend.getByLabel('Password').fill(TEST_PASSWORD);
  await friend.getByRole('button', { name: /create account and join/i }).click();
  await expect(friend).toHaveURL(/\/dashboard/);

  // A viewer is told why, not left with a button that does nothing.
  await friend.goto('/categories');
  await friend
    .getByRole('button', { name: /add category|new category/i })
    .first()
    .click();
  const dialog = friend.getByRole('dialog');
  await dialog.getByLabel(/name/i).first().fill('Mine');
  await dialog
    .getByRole('button', { name: /add|create|save/i })
    .last()
    .click();
  await expect(friend.getByText('Your role does not allow that.')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Sam Friend')).toBeVisible();
  await expect(page.getByText(/invites not used yet/i)).toHaveCount(0);
  await page.getByRole('button', { name: /remove user/i }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Sam Friend')).toHaveCount(0);

  await friend.goto('/organizations');
  await expect(friend.getByText('Shared Workshop')).toHaveCount(0);
});

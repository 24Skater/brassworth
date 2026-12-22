import { test, expect, type Page } from '@playwright/test';
import { logIn, signUpWithProperty } from '../e2e/helpers';

/** What the server holds, read with the page's own session. */
async function stored<T>(page: Page, collection: string): Promise<T[]> {
  return page.evaluate(async (name) => {
    const { organizations } = await (await fetch('/api/orgs')).json();
    const res = await fetch(`/api/orgs/${organizations[0].id}/${name}`);
    return (await res.json()).rows;
  }, collection);
}

async function attach(page: Page, photos: Buffer[]): Promise<void> {
  if (photos.length === 0) return;
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles(
      photos.map((buffer, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer }))
    );
  await expect(page.getByAltText(/^Item \d+$/)).toHaveCount(photos.length);
}

async function addItem(page: Page, name: string, photos: Buffer[] = []): Promise<void> {
  await page.goto('/items/new');
  await page.getByLabel(/^name/i).fill(name);
  await page.getByLabel(/^brand/i).fill('Milwaukee');
  await attach(page, photos);
  await page.getByRole('button', { name: /create item/i }).click();
  await expect(page).toHaveURL(/\/items$/);
  await expect(page.getByText(name).first()).toBeVisible();
}

/** Noise does not compress, so this is as heavy as a photo from a phone. */
async function heavyPhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1200;
    const context = canvas.getContext('2d')!;
    const image = context.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < image.data.length; i++) {
      image.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

const itemId = async (page: Page, name: string) =>
  (await stored<{ id: string; name: string }>(page, 'items')).find((i) => i.name === name)!.id;

test("editing one item keeps every item's history and photos", async ({ page }) => {
  await signUpWithProperty(page);
  const photo = await heavyPhoto(page);
  await addItem(page, 'Impact Driver', [photo]);
  await addItem(page, 'Table Saw', [photo]);

  await page.goto(`/items/${await itemId(page, 'Table Saw')}`);
  await page.getByTestId('record-event').click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^record$/i })
    .click();
  await expect.poll(async () => (await stored(page, 'item-events')).length).toBe(1);
  const photosBefore = await stored(page, 'photos');
  expect(photosBefore).toHaveLength(2);

  const driver = await itemId(page, 'Impact Driver');
  await page.goto(`/items/${driver}/edit`);
  await expect(page.getByLabel(/^name/i)).toHaveValue('Impact Driver');
  await page.getByLabel(/^name/i).fill('Hammer Drill');
  await page.getByLabel(/^brand/i).fill('');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page).toHaveURL(new RegExp(`/items/${driver}$`));

  expect(await stored(page, 'item-events')).toHaveLength(1);
  expect(await stored(page, 'photos')).toEqual(photosBefore);
  const items = await stored<{ id: string; name: string; brand: string }>(page, 'items');
  expect(items.map((i) => i.name).sort()).toEqual(['Hammer Drill', 'Table Saw']);
  expect(items.find((i) => i.id === driver)?.brand).toBeFalsy();
});

test('stores a phone-sized photo shrunk, and removes only the one asked for', async ({ page }) => {
  await signUpWithProperty(page);
  const photo = await heavyPhoto(page);
  expect(photo.length).toBeGreaterThan(5 * 1024 * 1024);
  await addItem(page, 'Camera', [photo, photo]);

  const photos = await stored<{ id: string; fileUrl: string }>(page, 'photos');
  expect(photos).toHaveLength(2);
  for (const { fileUrl } of photos) {
    expect(fileUrl).toMatch(/^data:image\/jpeg;base64,/);
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, fileUrl);
    expect(size).toEqual([1600, 800]);
  }

  await page.goto(`/items/${await itemId(page, 'Camera')}/edit`);
  await expect(page.getByAltText(/^Item \d+$/)).toHaveCount(2);
  await page.getByAltText('Item 1').hover();
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page).not.toHaveURL(/edit/);

  const left = await stored<{ id: string }>(page, 'photos');
  expect(left.map((p) => p.id)).toEqual([photos[1]!.id]);
});

test('an account and its items are there after signing in from another browser', async ({
  page,
  browser,
}) => {
  const { email, password } = await signUpWithProperty(page);
  await addItem(page, 'Router');

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await logIn(other, email, password);
  await other.goto('/items');
  await expect(other.getByText('Router').first()).toBeVisible();
  await elsewhere.close();
});

test('editing keeps the category and location chosen before', async ({ page }) => {
  await signUpWithProperty(page);
  await addItem(page, 'Lathe');
  const id = await itemId(page, 'Lathe');
  // Set them over the API, so the edit form is the only thing that could blank them.
  await page.evaluate(async (item) => {
    const { organizations } = await (await fetch('/api/orgs')).json();
    const base = `/api/orgs/${organizations[0].id}`;
    const send = (path: string, method: string, body: unknown) =>
      fetch(`${base}/${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    await send('categories', 'POST', { id: 'cat', name: 'Shop' });
    await send('locations', 'POST', { id: 'loc', name: 'Bay 1' });
    await send(`items/${item}`, 'PATCH', { categoryId: 'cat', locationId: 'loc' });
  }, id);

  await page.goto(`/items/${id}/edit`);
  await expect(page.getByLabel(/^name/i)).toHaveValue('Lathe');
  await expect(page.getByLabel('Category')).toHaveText('Shop');
  await page.getByLabel(/^name/i).fill('Metal Lathe');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page).toHaveURL(new RegExp(`/items/${id}$`));

  expect(await stored(page, 'items')).toMatchObject([
    { name: 'Metal Lathe', categoryId: 'cat', locationId: 'loc', brand: 'Milwaukee' },
  ]);
});

test('a property can be deleted', async ({ page }) => {
  await signUpWithProperty(page, 'Old Shed');
  await page.goto('/organizations');
  await page.getByRole('button', { name: /delete/i }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: /delete/i })
    .click();

  await expect(page.getByText('Old Shed')).toHaveCount(0);
  const left = await page.evaluate(
    async () => (await (await fetch('/api/orgs')).json()).organizations
  );
  expect(left).toEqual([]);
});

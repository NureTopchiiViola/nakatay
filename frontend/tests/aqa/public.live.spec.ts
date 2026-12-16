import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { api, availabilityPath, firstCar, json, liveApiOrigin } from './live-api';

test('LIVE-01: catalog renders actual cars returned by the API', async ({ page }) => {
  const response = page.waitForResponse(response =>
    response.url().startsWith(`${liveApiOrigin}/api/cars/search?`) && response.ok(),
  );
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const body = await (await response).json() as { content: { trimId: number; title: string }[] };
  expect(body.content.length).toBeGreaterThan(0);
  const card = page.getByRole('region', { name: 'Автомобілі каталогу' })
    .locator(`a[href="/cars/${body.content[0].trimId}"]`)
    .getByRole('heading', { name: body.content[0].title, exact: true });
  await expect(card).toBeVisible();
});

test('LIVE-02: available test drive slots come from the live API', async ({ request }) => {
  const car = await firstCar(request);
  const path = availabilityPath(car.trimId);
  const result = await json<{ availableDates: { date: string; availableSlots: string[] }[] }>(await api(request, path));
  expect(Array.isArray(result.availableDates)).toBe(true);
  const days = new URLSearchParams(path.split('?')[1]);
  for (const day of result.availableDates) {
    expect(day.date >= days.get('from')! && day.date <= days.get('to')!).toBe(true);
    expect(new Date(`${day.date}T00:00:00Z`).getUTCDay()).not.toBe(0);
    expect(day.availableSlots.length).toBeGreaterThan(0);
    expect(new Set(day.availableSlots).size).toBe(day.availableSlots.length);
    for (const slot of day.availableSlots) {
      expect(new Date(slot).toISOString()).toMatch(new RegExp(`^${day.date}T(09|1[0-7]):00:00\\.000Z$`));
    }
  }
});

test('LIVE-03: checkout shows a real rejection for an unknown promo code', async ({ page, request }) => {
  const car = await firstCar(request);
  const details = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  const price = `${new Intl.NumberFormat('uk-UA').format(details.price)} ₴`;
  await page.goto(`/order/${car.trimId}`, { waitUntil: 'domcontentloaded' });
  const total = page.locator('.checkout-total');
  await expect(total).toContainText(price);
  await page.getByRole('textbox', { name: 'Промокод' }).fill(`AQA-${randomUUID()}`);
  const validation = page.waitForResponse(`${liveApiOrigin}/api/promo-codes/validate`);
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  const response = await validation;
  expect(response.status()).toBe(400);
  await expect(page.locator('#checkout-promo-error')).toHaveText('Промокод не знайдено');
  await expect(total).toContainText(price);
});

test('LIVE-04: guest requests to protected lists are rejected', async ({ request }) => {
  for (const path of ['/api/orders', '/api/test-drives', '/api/promo-codes'] as const) {
    expect([401, 403], path).toContain((await api(request, path)).status());
  }
});

test('LIVE-PROMO-API-01: checkout sends the amount expected by the live API @contract', async ({ page, request }) => {
  const car = await firstCar(request);
  const { price } = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  const code = `AQA-${randomUUID()}`;
  await page.goto(`/order/${car.trimId}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'Промокод' }).fill(code);
  const validation = page.waitForResponse(`${liveApiOrigin}/api/promo-codes/validate`);
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  const response = await validation;
  expect(response.status()).toBe(400);
  expect(response.request().postDataJSON()).toMatchObject({ code, orderAmount: price });
});

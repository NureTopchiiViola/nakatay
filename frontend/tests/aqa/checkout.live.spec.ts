import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { allowWrites, api, firstCar, getSession, hasToken, json, liveApiOrigin, openAs } from './live-api';

const money = (amount: number) => `${new Intl.NumberFormat('uk-UA').format(amount)} ₴`;

async function applyCode(page: Page, code: string) {
  await page.getByRole('textbox', { name: 'Промокод' }).fill(code);
  const validation = page.waitForResponse(`${liveApiOrigin}/api/promo-codes/validate`);
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  return validation;
}

test('LIVE-PROMO-03: an expired code is rejected at checkout', async ({ page, request }) => {
  const code = process.env.AQA_EXPIRED_PROMO_CODE?.trim();
  test.skip(!code, 'Provide an existing expired code in AQA_EXPIRED_PROMO_CODE.');
  const car = await firstCar(request);
  const { price } = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  await page.goto(`/order/${car.trimId}`, { waitUntil: 'domcontentloaded' });
  const response = await applyCode(page, code!);
  expect(response.status()).toBe(400);
  await expect(page.locator('#checkout-promo-error')).toHaveText('Термін дії промокоду закінчився');
  await expect(page.locator('.checkout-total')).toContainText(money(price));
});

test('LIVE-PROMO-01: checkout displays the live discount and restores the amount when cleared', async ({ page, request }) => {
  const code = process.env.AQA_VALID_PROMO_CODE?.trim();
  test.skip(!code, 'Provide an existing active code in AQA_VALID_PROMO_CODE.');
  const car = await firstCar(request);
  const { price } = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  const quote = await json<{ discountAmount: number; finalAmount: number }>(await api(request, '/api/promo-codes/validate', {
    method: 'POST', data: { code, orderAmount: price },
  }));
  expect(quote.discountAmount).toBeGreaterThan(0);

  await page.goto(`/order/${car.trimId}`, { waitUntil: 'domcontentloaded' });
  const response = await applyCode(page, code!);
  expect(response.status()).toBe(200);
  const total = page.locator('.checkout-total');
  await expect(total).toContainText(money(quote.finalAmount));
  await page.getByRole('textbox', { name: 'Промокод' }).clear();
  await expect(total).toContainText(money(price));
});

test('LIVE-PROMO-API-02: checkout forwards the code and the server saves the discounted order @contract', async ({ page, request, baseURL }) => {
  const code = process.env.AQA_VALID_PROMO_CODE?.trim();
  test.skip(!allowWrites || !hasToken('CLIENT') || !code, 'Requires a writable test API, client token and active promo code.');
  const client = await getSession(request, 'CLIENT');
  const car = await firstCar(request);
  const { price } = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  const quote = await json<{ code: string; finalAmount: number; discountAmount: number }>(await api(request, '/api/promo-codes/validate', {
    method: 'POST', data: { code, orderAmount: price },
  }));
  expect(quote.discountAmount).toBeGreaterThan(0);

  await openAs(page, baseURL, client, `/order/${car.trimId}`);
  expect((await applyCode(page, code!)).status()).toBe(200);
  await page.getByLabel("Ім'я та прізвище").fill('AQA Test');
  await page.getByLabel('Номер телефону').fill('0671234567');
  await page.getByLabel('Email').fill(client.profile.email);
  await page.getByRole('checkbox', { name: /Я погоджуюсь/ }).check();
  const created = page.waitForResponse(response => response.url() === `${liveApiOrigin}/api/orders` && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Підтвердити та надіслати заявку' }).click();
  const response = await created;
  expect(response.request().postDataJSON().promoCode).toBe(quote.code);
  const order = await json<{ id: number; promoCode: string; totalPrice: number }>(response, 201);
  const list = await json<typeof order[]>(await api(request, '/api/orders', client));
  expect(list.find(item => item.id === order.id)).toMatchObject({ promoCode: quote.code, totalPrice: quote.finalAmount });
});

import { basePrice, checkoutPath, expect, money, test } from './fixtures';

test('BUG-PROMO-01: checkout sends the amount as orderAmount', async ({ page, api }) => {
  await api({ role: 'CLIENT' });
  await page.goto(checkoutPath);
  await page.getByRole('textbox', { name: 'Промокод' }).fill('DEMO10');
  const validation = page.waitForRequest(request => request.url().endsWith('/api/promo-codes/validate'));
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  const request = await validation;

  expect(request.method()).toBe('POST');
  expect(request.postDataJSON()).toMatchObject({ code: 'DEMO10', orderAmount: basePrice });
});

test('BUG-PROMO-02: checkout forwards the applied code when creating an order', async ({ page, api }) => {
  await api({ role: 'CLIENT' });
  await page.goto(checkoutPath);
  await page.getByRole('textbox', { name: 'Промокод' }).fill('DEMO10');
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  await expect(page.locator('.checkout-total')).toContainText(money(900_000));

  await page.getByRole('checkbox', { name: /Я погоджуюсь/ }).check();
  const created = page.waitForRequest(request =>
    request.method() === 'POST' && request.url().endsWith('/api/orders'),
  );
  await page.getByRole('button', { name: 'Підтвердити та надіслати заявку' }).click();
  const request = await created;
  expect(request.postDataJSON()).toMatchObject({ carId: 42, promoCode: 'DEMO10' });
});

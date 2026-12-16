import type { Page } from '@playwright/test';
import { basePrice, checkoutPath, expect, money, test } from './fixtures';

const total = (page: Page) => page.locator('.checkout-total');
const codeInput = (page: Page) => page.getByRole('textbox', { name: 'Промокод' });
const promoError = (page: Page) => page.locator('#checkout-promo-error');

async function applyCode(page: Page, code: string) {
  await codeInput(page).fill(code);
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
}

test('PROMO-01: checkout applies a valid code and restores the price when cleared', async ({ page, api }) => {
  await api({ role: 'CLIENT' });
  await page.goto(checkoutPath);
  await expect(total(page)).toContainText(money(basePrice));

  await applyCode(page, 'demo10');
  await expect(page.getByText('Промокод (DEMO10)', { exact: true })).toBeVisible();
  await expect(total(page)).toContainText(money(900_000));

  await codeInput(page).clear();
  await expect(total(page)).toContainText(money(basePrice));
  await expect(page.getByText('Промокод (DEMO10)', { exact: true })).toHaveCount(0);
});

for (const [id, code, error] of [
  ['02', 'UNKNOWN', 'Промокод не знайдено'],
  ['03', 'EXPIRED', 'Термін дії промокоду закінчився'],
]) {
  test(`PROMO-${id}: ${code} is rejected and leaves the price unchanged`, async ({ page, api }) => {
    await api({ role: 'CLIENT' });
    await page.goto(checkoutPath);
    await applyCode(page, code);

    await expect(promoError(page)).toHaveText(error);
    await expect(codeInput(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(total(page)).toContainText(money(basePrice));
  });
}

test('PROMO-05: validate, create, apply and deactivate a promo code', async ({ page, api }) => {
  const fixture = await api();
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Промокоди' }).click();
  await page.getByRole('row').filter({ hasText: 'DEMO10' }).waitFor();
  await page.getByRole('button', { name: '+ Додати', exact: true }).click();
  const submit = page.getByRole('button', { name: 'Зберегти промокод' });
  await submit.click();
  await expect(page.getByText('Введіть код промокоду.', { exact: true })).toBeVisible();
  expect(fixture.promoCreateRequests).toBe(0);

  await page.getByLabel('Код промокоду *', { exact: true }).fill('aqa15');
  const discount = page.getByLabel('Розмір знижки (%) *', { exact: true });
  await discount.fill('101');
  await submit.click();
  await expect(page.getByText('Відсоткова знижка не може перевищувати 100%.')).toBeVisible();
  expect(fixture.promoCreateRequests).toBe(0);
  await discount.fill('15');
  await page.getByLabel('Ліміт використань (необов’язково)').fill('3');
  const created = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/api/promo-codes'));
  await submit.click();
  const response = await created;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toMatchObject({ code: 'AQA15', discountValue: 15, usageLimit: 3 });
  const row = page.getByRole('row').filter({ hasText: 'AQA15' });
  await expect(row).toContainText('Активний');

  const customer = await page.context().newPage();
  await customer.goto(checkoutPath);
  await applyCode(customer, 'AQA15');
  await expect(total(customer)).toContainText(money(850_000));

  await row.getByRole('button', { name: 'Деактивувати' }).click();
  await expect(row).toContainText('Неактивний');
  await customer.reload();
  await applyCode(customer, 'AQA15');
  await expect(promoError(customer)).toHaveText('Промокод неактивний');
  await expect(total(customer)).toContainText(money(basePrice));
});

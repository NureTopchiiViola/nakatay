import { drive, expect, test } from './fixtures';

test('TD-01: scheduled test drives show their statuses', async ({ page, api }) => {
  const statuses = [
    { id: 77, status: 'PENDING', label: 'Очікує підтвердження' },
    { id: 78, status: 'CONFIRMED', label: 'Підтверджено' },
    { id: 79, status: 'COMPLETED', label: 'Завершено' },
    { id: 80, status: 'CANCELLED', label: 'Скасовано' },
  ];
  await api({ testDrives: statuses.map(({ id, status }) => drive({ id, status })) });
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Тест-драйви' }).click();

  await expect(page.getByRole('columnheader')).toHaveText([
    'ID / Дата створення', 'Комплектація', 'Час тест-драйву', 'Клієнт', 'Статус',
  ]);
  for (const { id, label, status } of statuses) {
    const row = page.getByRole('row').filter({ hasText: `№${id}` });
    await expect(row.getByRole('cell', { name: 'Комплектація #42' })).toBeVisible();
    await expect(row.getByRole('cell', { name: /5 червня 2035.*10:00/ })).toBeVisible();
    await expect(row.getByRole('combobox')).toHaveValue(status);
    await expect(row.locator('option:checked')).toHaveText(label);
  }
});

test('TD-02: no test drives shows the empty state', async ({ page, api }) => {
  await api({ testDrives: [] });
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Тест-драйви' }).click();

  await expect(page.getByRole('heading', { name: 'Записів на тест-драйв поки немає' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('STATUS-01: an admin can change an order and a test drive status', async ({ page, api }) => {
  await api();
  await page.goto('/admin');
  const order = page.getByRole('row').filter({ hasText: '№61' }).getByRole('combobox');
  await expect(order).toHaveValue('new');
  const orderUpdate = page.waitForResponse(response => response.url().endsWith('/api/orders/61/status'));
  await order.selectOption('completed');
  const orderResponse = await orderUpdate;
  expect(orderResponse.request().method()).toBe('PUT');
  expect(orderResponse.request().postDataJSON()).toEqual({ status: 'completed' });
  await expect(order).toHaveValue('completed');

  const tab = page.getByRole('tab', { name: 'Тест-драйви' });
  await tab.click();
  const booking = page.getByRole('row').filter({ hasText: '№77' }).getByRole('combobox');
  await expect(booking).toHaveValue('PENDING');
  const bookingUpdate = page.waitForResponse(response => response.url().endsWith('/api/test-drives/77/status'));
  await booking.selectOption('CONFIRMED');
  const bookingResponse = await bookingUpdate;
  expect(bookingResponse.request().method()).toBe('PUT');
  expect(bookingResponse.request().postDataJSON()).toEqual({ status: 'CONFIRMED' });
  await expect(booking).toHaveValue('CONFIRMED');

  await page.reload();
  await expect(order).toHaveValue('completed');
  await tab.click();
  await expect(booking).toHaveValue('CONFIRMED');
});

test('PROMO-04: admin table shows all columns and refreshes the usage count', async ({ page, api }) => {
  const fixture = await api();
  await page.goto('/admin');
  const tab = page.getByRole('tab', { name: 'Промокоди' });
  await tab.click();

  await expect(page.getByRole('columnheader')).toHaveText([
    'Код', 'Тип знижки', 'Розмір', 'Ліміт', 'Фактично використано', 'Дата створення', 'Поточний статус', 'Дії',
  ]);
  const code = page.getByRole('row').filter({ hasText: 'DEMO10' });
  const uses = code.getByRole('cell').nth(4);
  await expect(uses).toHaveText('0');
  await expect(code.getByRole('cell', { name: 'Активний', exact: true })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'EXPIRED' })).toContainText('Термін дії сплив');

  fixture.promos[0].usedCount = 5;
  await page.reload();
  await tab.click();
  await expect(uses).toHaveText('5');
  await expect(code).toContainText('Ліміт вичерпано');
});

test('ROLE-01: the customer cannot open the admin panel', async ({ page, api }) => {
  await api({ role: 'CLIENT' });
  await page.goto('/admin');

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('tab', { name: 'Промокоди' })).toHaveCount(0);
});

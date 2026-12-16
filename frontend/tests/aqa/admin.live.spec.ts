import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { CustomerOrder, PromoCodeItem, UserTestDriveItem } from '../../src/api';
import { allowWrites, api, firstCar, getSession, hasToken, json, liveApiOrigin, openAs } from './live-api';
import type { APIRequestContext } from '@playwright/test';

test('LIVE-TD-01: admin sees bookings and statuses returned by the backend', async ({ page, request, baseURL }) => {
  test.skip(!hasToken('ADMIN'), 'AQA_ADMIN_TOKEN is required.');
  const admin = await getSession(request, 'ADMIN');
  const bookings = await json<UserTestDriveItem[]>(await api(request, '/api/test-drives', admin));
  test.skip(!bookings.length, 'This case requires at least one test drive.');
  const sample = bookings[0];
  await openAs(page, baseURL, admin, '/admin');
  await page.getByRole('tab', { name: 'Тест-драйви' }).click();
  await expect(page.getByRole('columnheader')).toHaveText([
    'ID / Дата створення', 'Комплектація', 'Час тест-драйву', 'Клієнт', 'Статус',
  ]);
  const row = page.getByRole('row').filter({ has: page.getByText(`№${sample.id}`, { exact: true }) });
  await expect(row.getByRole('cell', { name: `Комплектація #${sample.carTrimId}`, exact: true })).toBeVisible();
  await expect(row.getByRole('combobox')).toHaveValue(sample.status.toUpperCase());
});

test('LIVE-TD-02: the admin gets an empty state when the API has no bookings', async ({ page, request, baseURL }) => {
  test.skip(!hasToken('ADMIN'), 'AQA_ADMIN_TOKEN is required.');
  const admin = await getSession(request, 'ADMIN');
  const bookings = await json<UserTestDriveItem[]>(await api(request, '/api/test-drives', admin));
  test.skip(bookings.length > 0, 'This case requires an isolated database with no test drives.');
  await openAs(page, baseURL, admin, '/admin');
  await page.getByRole('tab', { name: 'Тест-драйви' }).click();
  await expect(page.getByRole('heading', { name: 'Записів на тест-драйв поки немає' })).toBeVisible();
});

test('LIVE-ROLE-01: the API refuses the admin promo list to a signed-in client', async ({ request }) => {
  test.skip(!hasToken('CLIENT'), 'AQA_CLIENT_TOKEN is required.');
  const client = await getSession(request, 'CLIENT');
  expect((await api(request, '/api/promo-codes', client)).status()).toBe(403);
});

test('LIVE-PROMO-04: the admin table shows the live usage count and required columns', async ({ page, request, baseURL }) => {
  test.skip(!hasToken('ADMIN'), 'AQA_ADMIN_TOKEN is required.');
  const admin = await getSession(request, 'ADMIN');
  const promos = await json<PromoCodeItem[]>(await api(request, '/api/promo-codes', admin));
  test.skip(!promos.length, 'This case requires an existing promo code.');
  await openAs(page, baseURL, admin, '/admin');
  await page.getByRole('tab', { name: 'Промокоди' }).click();
  await expect(page.getByRole('columnheader')).toHaveText([
    'Код', 'Тип знижки', 'Розмір', 'Ліміт', 'Фактично використано', 'Дата створення', 'Поточний статус', 'Дії',
  ]);
  const row = page.getByRole('row').filter({ has: page.getByText(promos[0].code, { exact: true }) });
  await expect(row.getByRole('cell').nth(4)).toHaveText(String(promos[0].usedCount));
});

test('LIVE-PROMO-05: create a code in admin, consume it on a real order and deactivate it', async ({ page, request, baseURL }) => {
  test.skip(!allowWrites || !hasToken('ADMIN') || !hasToken('CLIENT'), 'Requires a writable test API and both tokens.');
  const admin = await getSession(request, 'ADMIN');
  const client = await getSession(request, 'CLIENT');
  const car = await firstCar(request);
  const { price } = await json<{ price: number }>(await api(request, `/api/cars/${car.trimId}`));
  const discountValue = Math.min(10, price);
  expect(discountValue).toBeGreaterThan(0);
  const code = `AQA-${randomUUID().toUpperCase()}`;
  let promoId: number | undefined;
  let deactivated = false;
  try {
    await openAs(page, baseURL, admin, '/admin');
    await page.getByRole('tab', { name: 'Промокоди' }).click();
    await page.getByRole('button', { name: '+ Додати', exact: true }).click();
    const submit = page.getByRole('button', { name: 'Зберегти промокод' });
    await submit.click();
    await expect(page.getByText('Введіть код промокоду.', { exact: true })).toBeVisible();
    await page.getByLabel('Код промокоду *', { exact: true }).fill(code);
    await page.getByLabel('Тип знижки *', { exact: true }).selectOption('FIXED');
    await page.getByLabel('Розмір знижки (₴) *', { exact: true }).fill(String(discountValue));
    const created = page.waitForResponse(response =>
      response.url() === `${liveApiOrigin}/api/promo-codes` && response.request().method() === 'POST',
    );
    await submit.click();
    const promo = await json<PromoCodeItem>(await created, 201);
    promoId = promo.id;
    expect(promo).toMatchObject({ code, isActive: true, usedCount: 0 });
    const row = page.getByRole('row').filter({ has: page.getByText(code, { exact: true }) });
    await expect(row.getByRole('cell').nth(4)).toHaveText('0');

    const validation = await json<{ discountAmount: number; finalAmount: number }>(await api(request, '/api/promo-codes/validate', {
      method: 'POST', data: { code, orderAmount: price },
    }));
    expect(validation).toMatchObject({ discountAmount: discountValue, finalAmount: price - discountValue });
    const previewed = await json<PromoCodeItem[]>(await api(request, '/api/promo-codes', admin));
    expect(previewed.find(item => item.id === promoId)?.usedCount).toBe(0);

    const order = await json<CustomerOrder & { promoCode: string; discountAmount: number }>(await api(request, '/api/orders', {
      token: client.token, method: 'POST', data: {
        carId: car.trimId, selectedOptions: [], selectedOptionIds: [], totalPrice: price,
        paymentMethod: 'cash', contactName: 'AQA Test', contactPhone: '0671234567', contactEmail: client.profile.email, promoCode: code,
      },
    }), 201);
    const saved = await json<CustomerOrder[]>(await api(request, '/api/orders', client));
    expect(order).toMatchObject({ promoCode: code, discountAmount: discountValue, totalPrice: validation.finalAmount });
    expect(saved.find(item => item.id === order.id)).toMatchObject({ totalPrice: validation.finalAmount, promoCode: code });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Промокоди' }).click();
    await expect(row.getByRole('cell').nth(4)).toHaveText('1');

    await row.getByRole('button', { name: 'Деактивувати' }).click();
    await expect(row).toContainText('Неактивний');
    deactivated = true;
    const rejected = await api(request, '/api/promo-codes/validate', { method: 'POST', data: { code, orderAmount: price } });
    expect(await json<{ message: string }>(rejected, 400)).toMatchObject({ message: 'Промокод неактивний' });
  } finally {
    if (promoId !== undefined && !deactivated) {
      const result = await api(request, `/api/promo-codes/${promoId}/status?isActive=false`, { method: 'PATCH', token: admin.token });
      expect(result.ok(), `Cleanup could not deactivate test promo ${code}`).toBe(true);
    }
  }
});

test('LIVE-STATUS-01: order and test drive status updates persist in the live API', async ({ page, request, baseURL }) => {
  test.setTimeout(60_000);
  const orderId = Number(process.env.AQA_ORDER_ID);
  const driveId = Number(process.env.AQA_TEST_DRIVE_ID);
  test.skip(!allowWrites || !hasToken('ADMIN') || !hasToken('CLIENT')
    || !Number.isSafeInteger(orderId) || orderId <= 0 || !Number.isSafeInteger(driveId) || driveId <= 0,
  'Requires a writable test API, both tokens and the two fixture IDs.');
  const admin = await getSession(request, 'ADMIN');
  const client = await getSession(request, 'CLIENT');
  const orders = await json<CustomerOrder[]>(await api(request, '/api/orders', client));
  const drives = await json<UserTestDriveItem[]>(await api(request, '/api/test-drives', client));
  const order = orders.find(order => order.id === orderId);
  expect(order?.status, 'Use a new order owned by the test client').toBe('new');
  expect(drives.find(drive => drive.id === driveId)?.status, 'Use a pending booking owned by the test client').toBe('PENDING');
  const mailpit = process.env.AQA_MAILPIT_URL?.trim();
  const orderMail = { subject: `NAKATAY: Оновлено статус заявки №${orderId}`, recipient: order?.contact.email || client.profile.email, status: 'COMPLETED' };
  const driveMail = { subject: `NAKATAY: Оновлено статус запису на тест-драйв №${driveId}`, recipient: client.profile.email, status: 'CONFIRMED' };
  const oldOrderMail = mailpit ? await mailIds(request, mailpit, orderMail) : new Set<string>();
  const oldDriveMail = mailpit ? await mailIds(request, mailpit, driveMail) : new Set<string>();

  await openAs(page, baseURL, admin, '/admin');
  const statusOf = (id: number) => page.getByRole('row').filter({ has: page.getByText(`№${id}`, { exact: true }) }).getByRole('combobox');
  const orderUpdate = page.waitForResponse(`${liveApiOrigin}/api/orders/${orderId}/status`);
  await statusOf(orderId).selectOption('completed');
  expect((await orderUpdate).status()).toBe(200);
  await expect(statusOf(orderId)).toHaveValue('completed');
  await page.getByRole('tab', { name: 'Тест-драйви' }).click();
  const driveUpdate = page.waitForResponse(`${liveApiOrigin}/api/test-drives/${driveId}/status`);
  await statusOf(driveId).selectOption('CONFIRMED');
  expect((await driveUpdate).status()).toBe(200);
  await expect(statusOf(driveId)).toHaveValue('CONFIRMED');
  const updatedOrders = await json<CustomerOrder[]>(await api(request, '/api/orders', client));
  const updatedDrives = await json<UserTestDriveItem[]>(await api(request, '/api/test-drives', client));
  expect(updatedOrders.find(order => order.id === orderId)?.status).toBe('completed');
  expect(updatedDrives.find(drive => drive.id === driveId)?.status).toBe('CONFIRMED');

  await test.step('MAIL-E2E-01: verify delivery of both new messages in Mailpit', async step => {
    step.skip(!mailpit, 'Set AQA_MAILPIT_URL to verify live mail delivery.');
    await Promise.all([
      expectMail(request, mailpit!, orderMail, oldOrderMail),
      expectMail(request, mailpit!, driveMail, oldDriveMail),
    ]);
  });
});

type Message = { subject: string; recipient: string; status: string };

async function mailIds(request: APIRequestContext, mailpit: string, message: Message) {
  const search = new URL('/api/v1/search', mailpit);
  search.searchParams.set('query', `to:"${message.recipient}" subject:"${message.subject}"`);
  const response = await request.get(search.href, { maxRedirects: 0, timeout: 5_000 });
  const result = await json<{ messages: { ID: string }[] }>(response);
  return new Set((result.messages ?? []).map(item => item.ID));
}

async function expectMail(request: APIRequestContext, mailpit: string, message: Message, existing: Set<string>) {
  await expect.poll(async () => {
    const ids = await mailIds(request, mailpit, message);
    const id = [...ids].find(id => !existing.has(id));
    if (!id) return false;
    const url = new URL(`/api/v1/message/${encodeURIComponent(id)}`, mailpit);
    const result = await json<{ Subject: string; To: { Address: string }[]; Text: string }>(
      await request.get(url.href, { maxRedirects: 0, timeout: 5_000 }),
    );
    return result.Subject === message.subject
      && result.To.some(to => to.Address.toLowerCase() === message.recipient.toLowerCase())
      && result.Text.includes(message.status);
  }, { timeout: 12_000, message: `Expected new message: ${message.subject}` }).toBe(true);
}

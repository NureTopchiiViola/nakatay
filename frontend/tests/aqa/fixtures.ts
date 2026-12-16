import { test as base } from '@playwright/test';
import type { BrowserContext, Route } from '@playwright/test';
import type { CustomerOrder, PromoCodeItem, UserTestDriveItem } from '../../src/api';

export const basePrice = 1_000_000;
export const checkoutPath = '/order/42';
export const money = (amount: number) => `${new Intl.NumberFormat('uk-UA').format(amount)} ₴`;

const timestamp = '2025-06-01T10:00:00Z';
const contact = { name: 'Олена Коваль', phone: '0671234567', email: 'client@example.test' };
const testDrive = {
  id: 77,
  carTrimId: 42,
  scheduledAt: '2035-06-05T10:00:00Z',
  status: 'PENDING',
  contactName: contact.name,
  contactPhone: contact.phone,
  createdAt: timestamp,
} satisfies UserTestDriveItem;

function promo(overrides: Partial<PromoCodeItem> = {}): PromoCodeItem {
  return {
    id: 1,
    code: 'DEMO10',
    discountType: 'PERCENTAGE',
    discountValue: 10,
    usageLimit: 5,
    usedCount: 0,
    expiresAt: null,
    isActive: true,
    createdAt: timestamp,
    ...overrides,
  };
}

type Role = 'CLIENT' | 'ADMIN';

function session(role: Role) {
  const profile = { ...contact, role };
  const claims = Buffer.from(JSON.stringify(profile)).toString('base64url');
  return { profile, token: `fixture.${claims}.fixture` };
}

type Options = {
  role?: Role;
  testDrives?: UserTestDriveItem[];
};

export function drive(overrides: Partial<UserTestDriveItem> = {}): UserTestDriveItem {
  return { ...testDrive, ...overrides };
}

async function installApiFixture(context: BrowserContext, baseURL: string, options: Options = {}) {
  const role = options.role ?? 'ADMIN';
  const { profile, token } = session(role);
  const orders: CustomerOrder[] = [{
    id: 61,
    createdAt: timestamp,
    carId: 42,
    vehicleName: 'BMW 328i Sport',
    year: 1999,
    imageUrl: null,
    color: null,
    selectedOptions: [],
    totalPrice: basePrice,
    status: 'new',
    paymentMethod: 'cash',
    configurationData: null,
    contact,
  }];
  const testDrives = options.testDrives ?? [drive()];
  const promos = [promo(), promo({ id: 2, code: 'EXPIRED', expiresAt: timestamp })];
  const unexpectedRequests: string[] = [];
  let promoCreateRequests = 0;

  await context.addInitScript(({ origin, role, profile, token }) => {
    if (window.location.origin !== origin) return;
    localStorage.setItem('accessToken', token);
    localStorage.setItem('userRole', role);
    localStorage.setItem('userProfile', JSON.stringify(profile));
  }, { origin: baseURL, role, profile, token });

  await context.route('**/*', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();

    const path = url.pathname;
    const method = request.method();
    const send = (json: unknown, status = 200) => route.fulfill({ json, status });

    if (method === 'GET' && path === '/api/cars/42') {
      return send({ id: 42, brand: 'BMW', modelName: '328i', trimName: 'Sport', year: 1999, price: basePrice, galleryUrls: [] });
    }
    if (method === 'GET' && path === '/api/cars/search') {
      return send({ content: [], totalPages: 0 });
    }

    if (method === 'POST' && path === '/api/promo-codes/validate') {
      const { code, orderAmount } = request.postDataJSON();
      const offer = promos.find(item => item.code === String(code).toUpperCase());
      if (!offer) return send({ message: 'Промокод не знайдено' }, 400);
      if (!offer.isActive) return send({ message: 'Промокод неактивний' }, 400);
      if (offer.expiresAt && Date.parse(offer.expiresAt) <= Date.now()) {
        return send({ message: 'Термін дії промокоду закінчився' }, 400);
      }
      const amount = typeof orderAmount === 'number' ? orderAmount : basePrice;
      const discountAmount = offer.discountType === 'PERCENTAGE' ? amount * offer.discountValue / 100 : offer.discountValue;
      return send({ valid: true, code: offer.code, discountAmount, finalAmount: amount - discountAmount });
    }

    if (request.headers().authorization !== `Bearer ${token}`) return send({}, 401);

    if (method === 'GET' && path === '/api/orders') return send(orders);
    if (method === 'POST' && path === '/api/orders') {
      const order = { ...orders[0], id: 62 };
      orders.unshift(order);
      return send(order, 201);
    }
    if (method === 'GET' && path === '/api/test-drives') return send(testDrives);
    if (method === 'GET' && path === '/api/users/me') {
      return send({ id: 1, firstName: 'Олена', lastName: 'Коваль', ...profile });
    }

    if (role !== 'ADMIN' && (path.startsWith('/api/promo-codes') || path.endsWith('/status'))) {
      return send({}, 403);
    }

    const orderStatus = path.match(/^\/api\/orders\/(\d+)\/status$/);
    if (method === 'PUT' && orderStatus) {
      const item = orders.find(order => order.id === Number(orderStatus[1]));
      if (!item) return send({}, 404);
      item.status = request.postDataJSON().status;
      return send(item);
    }

    const testDriveStatus = path.match(/^\/api\/test-drives\/(\d+)\/status$/);
    if (method === 'PUT' && testDriveStatus) {
      const item = testDrives.find(drive => drive.id === Number(testDriveStatus[1]));
      if (!item) return send({}, 404);
      item.status = request.postDataJSON().status;
      return send(item);
    }

    if (path === '/api/promo-codes' && method === 'GET') return send(promos);
    if (path === '/api/promo-codes' && method === 'POST') {
      promoCreateRequests++;
      const item = promo({ ...request.postDataJSON(), id: 3 });
      promos.unshift(item);
      return send(item, 201);
    }

    const promoStatus = path.match(/^\/api\/promo-codes\/(\d+)\/status$/);
    if (method === 'PATCH' && promoStatus) {
      const item = promos.find(offer => offer.id === Number(promoStatus[1]));
      if (!item) return send({}, 404);
      item.isActive = url.searchParams.get('isActive') === 'true';
      return send(item);
    }

    unexpectedRequests.push(`${method} ${path}`);
    return send({ message: 'Unexpected API request in browser fixture' }, 501);
  });

  return {
    get promoCreateRequests() { return promoCreateRequests; },
    promos,
    unexpectedRequests,
  };
}

export const test = base.extend<{
  api: (options?: Options) => ReturnType<typeof installApiFixture>;
}>({
  api: async ({ context, baseURL }, runWithFixture) => {
    if (!baseURL) throw new Error('The browser fixture requires a local baseURL.');
    let mocks: Awaited<ReturnType<typeof installApiFixture>> | undefined;
    await runWithFixture(async options => {
      if (mocks) throw new Error('Install the API fixture once per test.');
      mocks = await installApiFixture(context, baseURL, options);
      return mocks;
    });
    if (mocks) base.expect(mocks.unexpectedRequests).toEqual([]);
  },
});

export { expect } from '@playwright/test';

import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';

const sharedApi = 'https://nakatay-backend-api-a91c65d785b6.herokuapp.com';
const url = new URL(process.env.AQA_API_URL || sharedApi);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

if ((!local && url.protocol !== 'https:') || !['http:', 'https:'].includes(url.protocol)
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
  throw new Error('AQA_API_URL must be an API origin. Remote origins must use HTTPS.');
}

export const liveApiOrigin = url.origin;
export const allowWrites = process.env.AQA_ALLOW_WRITES === '1' && Boolean(process.env.AQA_API_URL) && liveApiOrigin !== sharedApi;

export type Role = 'ADMIN' | 'CLIENT';
export type Session = { token: string; profile: { id: number; role: Role; email: string; firstName: string; lastName: string; phone: string | null } };

export function hasToken(role: Role) {
  return Boolean(process.env[`AQA_${role}_TOKEN`]?.trim());
}

export function api(
  request: APIRequestContext,
  path: `/api/${string}`,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH'; data?: object; token?: string } = {},
) {
  const { token, method = 'GET', data } = options;
  if (method !== 'GET' && !(method === 'POST' && path === '/api/promo-codes/validate') && !allowWrites) {
    throw new Error('Writes require an explicit test API and AQA_ALLOW_WRITES=1.');
  }
  return request.fetch(`${liveApiOrigin}${path}`, {
    method, data, headers: token ? { Authorization: `Bearer ${token}` } : {},
    maxRedirects: 0, timeout: 12_000,
  });
}

export async function json<T>(response: { status(): number; url(): string; json(): Promise<unknown> }, expectedStatus = 200): Promise<T> {
  expect(response.status(), `${new URL(response.url()).pathname} returned an unexpected HTTP status`).toBe(expectedStatus);
  return await response.json() as T;
}

export async function getSession(request: APIRequestContext, role: Role): Promise<Session> {
  const token = process.env[`AQA_${role}_TOKEN`]?.trim();
  if (!token) throw new Error(`Set AQA_${role}_TOKEN to a valid session on the selected API.`);
  const profile = await json<Session['profile']>(await api(request, '/api/users/me', { token }));
  expect(profile.role, 'Role returned by the live backend').toBe(role);
  return { token, profile };
}

export async function openAs(page: Page, baseURL: string | undefined, session: Session, path: string) {
  if (!baseURL) throw new Error('Missing AQA frontend URL.');
  const { token, profile } = session;
  await page.addInitScript(({ origin, token, profile }) => {
    if (location.origin !== origin) return;
    localStorage.setItem('accessToken', token);
    localStorage.setItem('userRole', profile.role);
    localStorage.setItem('userId', String(profile.id));
    localStorage.setItem('userProfile', JSON.stringify({
      name: [profile.firstName, profile.lastName].filter(Boolean).join(' '), email: profile.email, phone: profile.phone,
    }));
  }, { origin: baseURL, token, profile });
  await page.goto(path, { waitUntil: 'domcontentloaded' });
}

export async function firstCar(request: APIRequestContext) {
  const list = await json<{ content: { trimId: number; title: string }[] }>(
    await api(request, '/api/cars/search?page=0&size=1'),
  );
  expect(list.content.length, 'The target API needs an active catalog trim').toBeGreaterThan(0);
  return list.content[0];
}

export function availabilityPath(trimId: number) {
  const tomorrow = Date.now() + 86_400_000;
  const from = new Date(tomorrow).toISOString().slice(0, 10);
  const to = new Date(tomorrow + 6 * 86_400_000).toISOString().slice(0, 10);
  return `/api/test-drives/availability?carTrimId=${trimId}&from=${from}&to=${to}` as const;
}

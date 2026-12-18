import type { Configuration } from './pages/Configurator/configuration';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://nakatay-backend-api-a91c65d785b6.herokuapp.com';

export interface FavoriteCar {
  id: number;
  imageSrc: string;
  title: string;
  year: string | number;
  engine: string;
  transmission: string;
  price: string;
}

interface FavoriteCarResponse {
  trimId: number;
  title: string;
  year: number;
  engine: string;
  transmission: string;
  price: number;
  imageUrl: string | null;
}

export function getCarImageUrl(url: string | null | undefined): string {
  if (!url) return '';

  const imageUrl = new URL(url, API_BASE_URL);
  if (imageUrl.hostname === 'example.com' || imageUrl.hostname.endsWith('.example.com')) {
    return '';
  }
  return imageUrl.href;
}

export function getCarImageUrls(urls: string[] | null | undefined): string[] {
  return (urls ?? []).map(getCarImageUrl).filter(Boolean);
}

export function formatCarPrice(value: number): string {
  return `${new Intl.NumberFormat('uk-UA').format(value)} ₴`;
}

export function formatTransmission(value: string): string {
  if (value === 'AUTOMATIC') return 'Автомат';
  if (value.startsWith('CVT')) return 'CVT';
  if (value.startsWith('PDK')) return 'PDK';
  return value;
}

function getAccessToken(): string {
  const token = localStorage.getItem('accessToken');
  if (!token) throw new Error('Unauthorized');
  return token;
}

async function requestFavoriteCars(
  userId: string,
  trimId: number,
  method: 'PUT' | 'DELETE',
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/users/${userId}/favorites/${trimId}`, {
    method,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Favorite request failed: ${response.status}`);
  }
}

export async function fetchFavoriteCars(
  userId: string,
  signal?: AbortSignal,
): Promise<FavoriteCar[]> {
  const response = await fetch(`${API_BASE_URL}/api/users/${userId}/favorites`, {
    signal,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Favorite request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isFavoriteCarResponse)) {
    throw new Error('The favorites endpoint returned an invalid response.');
  }

  return data.map((car) => ({
    id: car.trimId,
    imageSrc: getCarImageUrl(car.imageUrl),
    title: car.title,
    year: car.year,
    engine: car.engine,
    transmission: formatTransmission(car.transmission),
    price: formatCarPrice(car.price),
  }));
}

export function addFavoriteCar(userId: string, trimId: number): Promise<void> {
  return requestFavoriteCars(userId, trimId, 'PUT');
}

export function removeFavoriteCar(userId: string, trimId: number): Promise<void> {
  return requestFavoriteCars(userId, trimId, 'DELETE');
}

export interface SavedCustomBuild {
  id: number;
  modelName: string;
  configuration: Configuration;
  createdAt: string;
}

export interface SharedCustomBuild {
  shareCode: string;
  url: string;
  modelName: string;
  configuration: Configuration;
  createdAt: string;
}

export async function saveCustomBuild(
  modelName: string,
  configuration: Configuration,
): Promise<SavedCustomBuild> {
  const response = await fetch(`${API_BASE_URL}/api/configurator/custom-builds`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ modelName, configuration }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Custom build request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isSavedCustomBuild(data)) {
    throw new Error('The custom build endpoint returned an invalid response.');
  }
  return data;
}

export async function updateCustomBuild(
  buildId: number,
  modelName: string,
  configuration: Configuration,
): Promise<SavedCustomBuild> {
  const response = await fetch(`${API_BASE_URL}/api/configurator/custom-builds/${buildId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ modelName, configuration }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Custom build request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isSavedCustomBuild(data)) {
    throw new Error('The custom build endpoint returned an invalid response.');
  }
  return data;
}

export async function fetchCustomBuilds(signal?: AbortSignal): Promise<SavedCustomBuild[]> {
  const response = await fetch(`${API_BASE_URL}/api/configurator/custom-builds`, {
    signal,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Custom build request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isSavedCustomBuild)) {
    throw new Error('The custom builds endpoint returned an invalid response.');
  }
  return data;
}

export async function deleteCustomBuild(buildId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/configurator/custom-builds/${buildId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Custom build delete failed: ${response.status}`);
  }
}

export async function createPublicCustomBuildShare(
  modelName: string,
  configuration: Configuration,
  signal?: AbortSignal,
): Promise<SharedCustomBuild> {
  const response = await fetch(`${API_BASE_URL}/api/configurator/custom-builds/share`, {
    method: 'POST',
    signal,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ modelName, configuration }),
  });

  if (!response.ok) {
    throw new Error(`Public custom build request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isSharedCustomBuild(data)) {
    throw new Error('The public custom build endpoint returned an invalid response.');
  }
  return data;
}

export async function fetchPublicCustomBuildShare(
  shareCode: string,
  signal?: AbortSignal,
): Promise<SharedCustomBuild> {
  const response = await fetch(
    `${API_BASE_URL}/api/configurator/custom-builds/share/${encodeURIComponent(shareCode)}`,
    {
      signal,
      headers: { Accept: 'application/json' },
    },
  );

  if (!response.ok) {
    throw new Error(`Public custom build request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isSharedCustomBuild(data)) {
    throw new Error('The public custom build endpoint returned an invalid response.');
  }
  return data;
}

function isSavedCustomBuild(value: unknown): value is SavedCustomBuild {
  if (!value || typeof value !== 'object') return false;
  const build = value as Record<string, unknown>;
  return Number.isSafeInteger(build.id)
    && typeof build.modelName === 'string'
    && typeof build.createdAt === 'string'
    && isConfiguration(build.configuration);
}

function isSharedCustomBuild(value: unknown): value is SharedCustomBuild {
  if (!value || typeof value !== 'object') return false;
  const build = value as Record<string, unknown>;
  return typeof build.shareCode === 'string'
    && build.shareCode.length > 0
    && typeof build.url === 'string'
    && build.url.startsWith('/create?shareCode=')
    && typeof build.modelName === 'string'
    && typeof build.createdAt === 'string'
    && isConfiguration(build.configuration);
}

function isConfiguration(value: unknown): value is Configuration {
  if (!value || typeof value !== 'object') return false;
  const configuration = value as Record<string, unknown>;
  return ['graphite', 'titanium', 'sapphire', 'crimson', 'obsidian'].includes(String(configuration.paint))
    && ['alloy', 'forged', 'carbon'].includes(String(configuration.wheels))
    && ['black', 'cognac', 'ivory'].includes(String(configuration.interior))
    && ['carbon', 'wood'].includes(String(configuration.decor))
    && ['standard', 'comfort', 'sport'].includes(String(configuration.package))
    && Array.isArray(configuration.extras)
    && configuration.extras.every(extra => ['spoiler', 'matrix', 'night', 'recorder'].includes(String(extra)));
}

function isFavoriteCarResponse(value: unknown): value is FavoriteCarResponse {
  if (!value || typeof value !== 'object') return false;
  const car = value as Record<string, unknown>;
  return Number.isSafeInteger(car.trimId)
    && typeof car.title === 'string'
    && typeof car.year === 'number'
    && typeof car.engine === 'string'
    && typeof car.transmission === 'string'
    && typeof car.price === 'number'
    && (typeof car.imageUrl === 'string' || car.imageUrl === null);
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
}

export type OrderStatus = 'new' | 'in_progress' | 'completed' | 'cancelled';
export type OrderPaymentMethod = 'cash' | 'leasing' | 'credit';

export interface CustomerOrder {
  id: number;
  createdAt: string;
  carId: number | null;
  vehicleName: string;
  year: number | null;
  imageUrl: string | null;
  color: string | null;
  selectedOptions: string[];
  totalPrice: number;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod | null;
  configurationData: string | null;
  contact: {
    name: string | null;
    phone: string | null;
    email: string | null;
  };
}

export interface CreateOrderRequest {
  selectedOptionIds?: number[];
  promoCode?: string;
  carId: number | null;
  vehicleName: string;
  year: number | null;
  imageUrl: string;
  color: string;
  selectedOptions: string[];
  totalPrice: number;
  paymentMethod: OrderPaymentMethod;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  configurationData: string | null;
}

export async function createOrder(order: CreateOrderRequest): Promise<CustomerOrder> {
  const response = await fetch(`${API_BASE_URL}/api/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(order),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Order request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isCustomerOrder(data)) {
    throw new Error('The orders endpoint returned an invalid response.');
  }
  return data;
}

export async function fetchOrders(signal?: AbortSignal): Promise<CustomerOrder[]> {
  const response = await fetch(`${API_BASE_URL}/api/orders`, {
    signal,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Order request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isCustomerOrder)) {
    throw new Error('The orders endpoint returned an invalid response.');
  }
  return data;
}

function isCustomerOrder(value: unknown): value is CustomerOrder {
  if (!value || typeof value !== 'object') return false;
  const order = value as Record<string, unknown>;
  const contact = order.contact;
  return Number.isSafeInteger(order.id)
    && typeof order.createdAt === 'string'
    && (typeof order.carId === 'number' || order.carId === null)
    && typeof order.vehicleName === 'string'
    && (typeof order.year === 'number' || order.year === null)
    && (typeof order.imageUrl === 'string' || order.imageUrl === null)
    && (typeof order.color === 'string' || order.color === null)
    && Array.isArray(order.selectedOptions)
    && order.selectedOptions.every(option => typeof option === 'string')
    && typeof order.totalPrice === 'number'
    && ['new', 'in_progress', 'completed', 'cancelled'].includes(String(order.status))
    && (['cash', 'leasing', 'credit'].includes(String(order.paymentMethod)) || order.paymentMethod === null)
    && (typeof order.configurationData === 'string' || order.configurationData === null)
    && typeof contact === 'object'
    && contact !== null
    && ['name', 'phone', 'email'].every(field =>
      typeof (contact as Record<string, unknown>)[field] === 'string'
      || (contact as Record<string, unknown>)[field] === null,
    );
}

export async function fetchUserProfile(): Promise<UserProfile> {
  const token = localStorage.getItem('accessToken');
  if (!token) {
    throw new Error('No access token');
  }

  const response = await fetch(`${API_BASE_URL}/api/users/me`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    throw new Error('Failed to fetch profile');
  }

  const profile = await response.json() as {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
    role: string;
  };

  return {
    id: String(profile.id),
    name: [profile.firstName, profile.lastName].filter(Boolean).join(' '),
    email: profile.email,
    phone: profile.phone ?? undefined,
    role: profile.role,
  };
}

export async function updateOrderStatus(orderId: number, status: OrderStatus): Promise<CustomerOrder> {
  const response = await fetch(`${API_BASE_URL}/api/orders/${orderId}/status`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Failed to update order status: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isCustomerOrder(data)) {
    throw new Error('The order status endpoint returned an invalid response.');
  }
  return data;
}

export interface TestDriveAvailableDate {
  date: string;
  availableSlots: string[];
}

export interface TestDriveAvailabilityResponse {
  availableDates: TestDriveAvailableDate[];
  scheduledAt: string | null;
  scheduledAtAvailable: boolean | null;
}

export interface CreateTestDrivePayload {
  carTrimId: number;
  scheduledAt: string;
  contactName: string;
  contactPhone: string;
}

export interface TestDriveBookingResponse {
  id: number;
  carTrimId: number;
  scheduledAt: string;
  status: string;
  contactName: string;
  contactPhone: string;
  createdAt: string;
}

export async function fetchTestDriveAvailability(
  carTrimId: number,
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<TestDriveAvailabilityResponse> {
  const params = new URLSearchParams({
    carTrimId: String(carTrimId),
    from,
    to,
  });

  const response = await fetch(
    `${API_BASE_URL}/api/test-drives/availability?${params.toString()}`,
    {
      signal,
      headers: {
        Accept: 'application/json',
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch test drive availability: ${response.status}`);
  }

  return (await response.json()) as TestDriveAvailabilityResponse;
}

export async function createTestDrive(
  payload: CreateTestDrivePayload,
): Promise<TestDriveBookingResponse> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Unauthorized');
  }

  const response = await fetch(`${API_BASE_URL}/api/test-drives`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    let message = `Failed to create test drive: ${response.status}`;
    try {
      const errBody = (await response.json()) as { message?: string; error?: string };
      if (errBody.message) message = errBody.message;
      else if (errBody.error) message = errBody.error;
    } catch {
    }
    throw new Error(message);
  }

  return (await response.json()) as TestDriveBookingResponse;
}

export type ReviewSourceType = 'ORDER' | 'TEST_DRIVE';

export interface CarReviewItem {
  id: number;
  rating: number;
  comment: string;
  createdAt: string;
  sourceType?: ReviewSourceType | null;
  authorName?: string | null;
}

export interface CreateReviewPayload {
  carModelId: number;
  orderId?: number | null;
  testDriveId?: number | null;
  rating: number;
  comment: string;
}

export interface UserTestDriveItem {
  id: number;
  carTrimId: number;
  scheduledAt: string;
  status: string;
  contactName: string;
  contactPhone: string;
  createdAt: string;
}

export async function fetchCarReviews(
  carId: number,
  signal?: AbortSignal,
): Promise<CarReviewItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/cars/${carId}/reviews`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch reviews: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Reviews endpoint returned an invalid response.');
  }

  return data.map((item) => {
    const raw = (item ?? {}) as Record<string, unknown>;
    const rawSource = typeof raw.sourceType === 'string' ? raw.sourceType.toUpperCase() : null;
    const sourceType: ReviewSourceType | null =
      rawSource === 'ORDER' || rawSource === 'TEST_DRIVE' ? rawSource : null;

    return {
      id: Number(raw.id ?? 0),
      rating: Number(raw.rating ?? 0),
      comment: typeof raw.comment === 'string' ? raw.comment : '',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
      sourceType,
      authorName: typeof raw.authorName === 'string' && raw.authorName.trim()
        ? raw.authorName.trim()
        : null,
    };
  });
}

export async function createCarReview(payload: CreateReviewPayload): Promise<CarReviewItem> {
  const response = await fetch(`${API_BASE_URL}/api/reviews`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      carModelId: payload.carModelId,
      orderId: payload.orderId ?? null,
      testDriveId: payload.testDriveId ?? null,
      rating: payload.rating,
      comment: payload.comment,
    }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    let message = `Failed to create review: ${response.status}`;
    try {
      const errBody = await response.json() as Record<string, unknown>;
      if (typeof errBody.message === 'string' && errBody.message.trim()) {
        message = errBody.message;
      }
    } catch {
      // игнорируем ошибку парсинга тела ошибки
    }
    throw new Error(message);
  }

  const raw = await response.json() as Record<string, unknown>;
  const inferredSource: ReviewSourceType | null =
    payload.orderId ? 'ORDER' : payload.testDriveId ? 'TEST_DRIVE' : null;
  const rawSource = typeof raw.sourceType === 'string' ? raw.sourceType.toUpperCase() : null;
  const sourceType: ReviewSourceType | null =
    rawSource === 'ORDER' || rawSource === 'TEST_DRIVE' ? rawSource : inferredSource;

  return {
    id: Number(raw.id ?? Date.now()),
    rating: Number(raw.rating ?? payload.rating),
    comment: typeof raw.comment === 'string' ? raw.comment : payload.comment,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    sourceType,
    authorName: typeof raw.authorName === 'string' ? raw.authorName : null,
  };
}

export async function fetchUserTestDrives(signal?: AbortSignal): Promise<UserTestDriveItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/test-drives`, {
    signal,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch test drives: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    return [];
  }

  return data.map((item) => {
    const raw = (item ?? {}) as Record<string, unknown>;
    return {
      id: Number(raw.id ?? 0),
      carTrimId: Number(raw.carTrimId ?? 0),
      scheduledAt: typeof raw.scheduledAt === 'string' ? raw.scheduledAt : '',
      status: typeof raw.status === 'string' ? raw.status : '',
      contactName: typeof raw.contactName === 'string' ? raw.contactName : '',
      contactPhone: typeof raw.contactPhone === 'string' ? raw.contactPhone : '',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    };
  });
}

export type TestDriveStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export async function updateTestDriveStatus(
  testDriveId: number,
  status: TestDriveStatus,
): Promise<UserTestDriveItem> {
  const response = await fetch(`${API_BASE_URL}/api/test-drives/${testDriveId}/status`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ status }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Failed to update test drive status: ${response.status}`;
    try {
      const errBody = (await response.json()) as { message?: string; error?: string };
      if (errBody.message) message = errBody.message;
      else if (errBody.error) message = errBody.error;
    } catch {
    }
    throw new Error(message);
  }

  const raw = (await response.json()) as Record<string, unknown>;
  return {
    id: Number(raw.id ?? testDriveId),
    carTrimId: Number(raw.carTrimId ?? 0),
    scheduledAt: typeof raw.scheduledAt === 'string' ? raw.scheduledAt : '',
    status: typeof raw.status === 'string' ? raw.status : status,
    contactName: typeof raw.contactName === 'string' ? raw.contactName : '',
    contactPhone: typeof raw.contactPhone === 'string' ? raw.contactPhone : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export type PromoDiscountType = 'PERCENTAGE' | 'FIXED';

export interface PromoCodeItem {
  id: number;
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  usageLimit: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export async function fetchPromoCodes(signal?: AbortSignal): Promise<PromoCodeItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/promo-codes`, {
    signal,
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    throw new Error(`Promo codes request failed: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isPromoCodeItem)) {
    throw new Error('The promo codes endpoint returned an invalid response.');
  }
  return data;
}

export interface CreatePromoCodePayload {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  usageLimit?: number | null;
  expiresAt?: string | null;
}

export async function createPromoCode(payload: CreatePromoCodePayload): Promise<PromoCodeItem> {
  const response = await fetch(`${API_BASE_URL}/api/promo-codes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code: payload.code.trim().toUpperCase(),
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      usageLimit: payload.usageLimit ?? null,
      expiresAt: payload.expiresAt ?? null,
    }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Не вдалося створити промокод (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string; error?: string };
      if (typeof errBody.message === 'string' && errBody.message.trim()) {
        message = errBody.message.trim();
      } else if (typeof errBody.error === 'string' && errBody.error.trim()) {
        message = errBody.error.trim();
      }
    } catch {
      // ігноруємо помилку парсингу тіла помилки
    }
    throw new Error(message);
  }

  const data: unknown = await response.json();
  if (!isPromoCodeItem(data)) {
    throw new Error('Сервер повернув некоректні дані промокоду.');
  }
  return data;
}

export async function updatePromoCodeStatus(
  promoId: number,
  isActive: boolean,
): Promise<PromoCodeItem> {
  const params = new URLSearchParams({ isActive: String(isActive) });
  const response = await fetch(
    `${API_BASE_URL}/api/promo-codes/${promoId}/status?${params.toString()}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${getAccessToken()}`,
        Accept: 'application/json',
      },
    },
  );

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Не вдалося змінити статус промокоду (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string; error?: string };
      if (typeof errBody.message === 'string' && errBody.message.trim()) {
        message = errBody.message.trim();
      }
    } catch {
      // ігноруємо помилку парсингу
    }
    throw new Error(message);
  }

  const data: unknown = await response.json();
  if (!isPromoCodeItem(data)) {
    throw new Error('Сервер повернув некоректні дані промокоду.');
  }
  return data;
}

function isPromoCodeItem(value: unknown): value is PromoCodeItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return Number.isSafeInteger(item.id)
    && typeof item.code === 'string'
    && (item.discountType === 'PERCENTAGE' || item.discountType === 'FIXED')
    && typeof item.discountValue === 'number'
    && (typeof item.usageLimit === 'number' || item.usageLimit === null)
    && typeof item.usedCount === 'number'
    && (typeof item.expiresAt === 'string' || item.expiresAt === null)
    && typeof item.isActive === 'boolean'
    && typeof item.createdAt === 'string';
}

export interface ValidatePromoCodeResponse {
  code?: string;
  valid?: boolean;
  message?: string;
  discountAmount?: number;
  discountPercent?: number;
  finalAmount?: number;
  finalPrice?: number;
  totalPrice?: number;
}

export async function validatePromoCode(
  code: string,
  orderAmount: number,
  signal?: AbortSignal,
  
): Promise<ValidatePromoCodeResponse> {
  const normalizedCode = code.trim();
  if (!normalizedCode) {
    throw new Error('Введіть промокод.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const token = localStorage.getItem('accessToken');
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}/api/promo-codes/validate`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      code: normalizedCode,
      orderAmount,
    }),
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const data = payload && typeof payload === 'object'
    ? (payload as Record<string, unknown>)
    : null;

  const backendMessage =
    typeof data?.message === 'string' && data.message.trim()
      ? data.message.trim()
      : typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : '';

  if (!response.ok) {
    throw new Error(backendMessage || 'Недійсний промокод або помилка перевірки.');
  }

  if (data && data.valid === false) {
    throw new Error(backendMessage || 'Промокод недійсний або термін його дії минув.');
  }

  return {
      valid: typeof data?.valid === 'boolean' ? data.valid : true,
      code: typeof data?.code === 'string' ? data.code : normalizedCode.toUpperCase(),
      message: backendMessage || undefined,
      discountAmount: typeof data?.discountAmount === 'number' ? data.discountAmount : undefined,
      discountPercent: typeof data?.discountPercent === 'number' ? data.discountPercent : undefined,
      finalAmount: typeof data?.finalAmount === 'number' ? data.finalAmount : undefined,
      finalPrice:
        typeof data?.finalPrice === 'number'
          ? data.finalPrice
          : typeof data?.finalAmount === 'number'
            ? data.finalAmount
            : undefined,
      totalPrice: typeof data?.totalPrice === 'number' ? data.totalPrice : undefined,
    };
}

export interface AiChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatRequestPayload {
  message: string;
  history?: AiChatHistoryItem[];
  currentCarId?: number | null;
  currentTrimId?: number | null;
}

export interface AiRecommendedCar {
  id: number;
  trimId: number;
  title: string;
  price: number;
  imageUrl: string | null;
  year: number | null;
  bodyType: string;
  engine: string;
  transmission: string;
}

export interface AiChatResponsePayload {
  reply: string;
  recommendedCars: AiRecommendedCar[];
}

export async function sendAiChat(
  payload: AiChatRequestPayload,
  signal?: AbortSignal,
): Promise<AiChatResponsePayload> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  const token = localStorage.getItem('accessToken');
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}/api/ai/chat`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      message: payload.message,
      history: payload.history ?? [],
      currentCarId: payload.currentCarId ?? null,
      currentTrimId: payload.currentTrimId ?? null,
    }),
  });

  if (!response.ok) {
    let message = `AI chat request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string; error?: string };
      if (typeof errBody.message === 'string' && errBody.message.trim()) {
        message = errBody.message.trim();
      } else if (typeof errBody.error === 'string' && errBody.error.trim()) {
        message = errBody.error.trim();
      }
    } catch {
    }
    throw new Error(message);
  }

  const data = (await response.json()) as Partial<AiChatResponsePayload>;
  return {
    reply: typeof data.reply === 'string' ? data.reply : '',
    recommendedCars: Array.isArray(data.recommendedCars) ? data.recommendedCars : [],
  };
}

export type ConfiguratorOptionCategory = 'EXTERIOR' | 'INTERIOR' | 'PACKAGES' | 'OPTIONS';

export interface AdminOptionItem {
  id: number;
  category: string;
  subCategory: string | null;
  name: string;
  priceModifier: number;
  assetUrl: string | null;
  isAvailable: boolean;
  optionGroup: string | null;
  visualCode: string | null;
  factoryDefault: boolean;
  requiredVisualCode: string | null;
}

export interface SaveAdminOptionPayload {
  carTrimId: number;
  category: ConfiguratorOptionCategory | string;
  subCategory?: string | null;
  name: string;
  priceModifier: number;
  assetUrl?: string | null;
  isAvailable?: boolean;
  optionGroup?: string | null;
  visualCode?: string | null;
  factoryDefault?: boolean;
  requiredVisualCode?: string | null;
}

export async function fetchConfiguratorSessionOptions(
  trimId: number,
  signal?: AbortSignal,
): Promise<{ trimId: number; title: string; options: AdminOptionItem[] }> {
  const response = await fetch(
    `${API_BASE_URL}/api/configurator/session?trimId=${encodeURIComponent(String(trimId))}`,
    {
      signal,
      headers: { Accept: 'application/json' },
    },
  );

  if (!response.ok) {
    throw new Error(`Не вдалося завантажити опції комплектації (${response.status})`);
  }

  const data = await response.json() as {
    trimId: number;
    title: string;
    options?: AdminOptionItem[];
  };

  return {
    trimId: data.trimId,
    title: data.title,
    options: Array.isArray(data.options) ? data.options : [],
  };
}

export async function createAdminOption(payload: SaveAdminOptionPayload): Promise<AdminOptionItem> {
  const response = await fetch(`${API_BASE_URL}/api/admin/options`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Не вдалося створити опцію (${response.status})`;
    try {
      const errBody = await response.json() as { message?: string; error?: string };
      if (errBody.message) message = errBody.message;
      else if (errBody.error) message = errBody.error;
    } catch {
    }
    throw new Error(message);
  }

  return await response.json() as AdminOptionItem;
}

export async function updateAdminOption(
  optionId: number,
  payload: SaveAdminOptionPayload,
): Promise<AdminOptionItem> {
  const response = await fetch(`${API_BASE_URL}/api/admin/options/${optionId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Не вдалося оновити опцію (${response.status})`;
    try {
      const errBody = await response.json() as { message?: string; error?: string };
      if (errBody.message) message = errBody.message;
      else if (errBody.error) message = errBody.error;
    } catch {
    }
    throw new Error(message);
  }

  return await response.json() as AdminOptionItem;
}

export async function deleteAdminOption(optionId: number): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/admin/options/${optionId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${getAccessToken()}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Unauthorized');
  }
  if (!response.ok) {
    let message = `Не вдалося видалити опцію (${response.status})`;
    try {
      const errBody = await response.json() as { message?: string; error?: string };
      if (errBody.message) message = errBody.message;
      else if (errBody.error) message = errBody.error;
    } catch {
    }
    throw new Error(message);
  }
}


import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MdDirectionsCarFilled } from 'react-icons/md';
import {
  DEFAULT_CONFIGURATION,
  INTERIORS,
  PACKAGES,
  PAINTS,
  WHEELS,
  configurationFromSearch,
  configurationToSearch,
  formatMoney,
} from '../Configurator/configuration';
import {
  createPromoCode,
  fetchOrders,
  fetchPromoCodes,
  fetchUserTestDrives,
  getCarImageUrl,
  updateOrderStatus,
  updatePromoCodeStatus,
  updateTestDriveStatus,
  createAdminOption,
  deleteAdminOption,
  fetchConfiguratorSessionOptions,
  updateAdminOption,
} from '../../api';
import type {
  CustomerOrder,
  OrderStatus,
  PromoCodeItem,
  PromoDiscountType,
  TestDriveStatus,
  UserTestDriveItem,
  AdminOptionItem,
  ConfiguratorOptionCategory,
} from '../../api';
import './Applications.css';
import { MediaManager } from './MediaManager';

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Нова',
  in_progress: 'В обробці',
  completed: 'Завершена',
  cancelled: 'Скасована',
};

const TEST_DRIVE_STATUS_LABELS: Record<TestDriveStatus, string> = {
  PENDING: 'Очікує підтвердження',
  CONFIRMED: 'Підтверджено',
  COMPLETED: 'Завершено',
  CANCELLED: 'Скасовано',
};

type SortOrder = 'newest' | 'oldest';
type AdminTab = 'applications' | 'test-drives' | 'promo-codes' | 'media' | 'options';

interface OptionFormErrors {
  carTrimId?: string;
  category?: string;
  name?: string;
  priceModifier?: string;
  submit?: string;
}

interface PromoFormErrors {
  code?: string;
  discountValue?: string;
  usageLimit?: string;
  expiresAt?: string;
  submit?: string;
}

const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'newest', label: 'Спочатку нові' },
  { value: 'oldest', label: 'Спочатку старі' },
];

function formatDate(value: string, variant: 'long' | 'dots' = 'long'): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  if (variant === 'dots') {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${day}.${month}.${year}`;
  }
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function formatDiscountType(type: PromoCodeItem['discountType']): string {
  return type === 'PERCENTAGE' ? 'Відсоток' : 'Фіксована сума';
}

function formatDiscountValue(promo: PromoCodeItem): string {
  if (promo.discountType === 'PERCENTAGE') {
    return `${promo.discountValue}%`;
  }
  return formatMoney(promo.discountValue);
}

function getPromoStatusLabel(promo: PromoCodeItem): { label: string; className: string } {
  const isExpired = promo.expiresAt ? new Date(promo.expiresAt).getTime() <= Date.now() : false;
  const isLimitReached = promo.usageLimit !== null && promo.usedCount >= promo.usageLimit;

  if (!promo.isActive) {
    return { label: 'Неактивний', className: 'promo-status-inactive' };
  }
  if (isExpired) {
    return { label: 'Термін дії сплив', className: 'promo-status-inactive' };
  }
  if (isLimitReached) {
    return { label: 'Ліміт вичерпано', className: 'promo-status-inactive' };
  }
  return { label: 'Активний', className: 'promo-status-active' };
}

function getVehicleLink(application: CustomerOrder): string {
  if (application.carId !== null && application.configurationData) {
    const params = new URLSearchParams(application.configurationData);
    if (params.get('configured') === '1') {
      params.set('carId', String(application.carId));
      return `/create?${params.toString()}`;
    }
  }
  if (application.carId !== null) return `/cars/${application.carId}`;

  if (application.configurationData) {
    const savedConfiguration = configurationFromSearch(`?${application.configurationData}`);
    return `/create?${configurationToSearch(savedConfiguration)}`;
  }

  const savedOptions = new Set(application.selectedOptions);
  return `/create?${configurationToSearch({
    ...DEFAULT_CONFIGURATION,
    paint: PAINTS.find(paint => paint.name === application.color)?.id ?? DEFAULT_CONFIGURATION.paint,
    wheels: WHEELS.find(wheel => savedOptions.has(wheel.name))?.id ?? DEFAULT_CONFIGURATION.wheels,
    interior: INTERIORS.find(interior =>
      savedOptions.has(interior.summary) || savedOptions.has(interior.name),
    )?.id ?? DEFAULT_CONFIGURATION.interior,
    package: PACKAGES.find(option => savedOptions.has(option.name))?.id ?? DEFAULT_CONFIGURATION.package,
  })}`;
}

export function Applications({ headingLevel = 1 }: { headingLevel?: 1 | 2 } = {}) {
  const [applications, setApplications] = useState<CustomerOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const location = useLocation();
  const createdApplicationId = (location.state as { createdApplicationId?: string } | null)?.createdApplicationId;
  const isAdmin = localStorage.getItem('userRole')?.toUpperCase() === 'ADMIN';
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [activeTab, setActiveTab] = useState<AdminTab>('applications');

  const [testDrives, setTestDrives] = useState<UserTestDriveItem[]>([]);
  const [isLoadingTestDrives, setIsLoadingTestDrives] = useState(false);
  const [testDriveError, setTestDriveError] = useState('');
  const [updatingTestDriveId, setUpdatingTestDriveId] = useState<number | null>(null);

  const [promoCodes, setPromoCodes] = useState<PromoCodeItem[]>([]);
  const [isLoadingPromos, setIsLoadingPromos] = useState(false);
  const [promoError, setPromoError] = useState('');
  const [isPromoFormOpen, setIsPromoFormOpen] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoDiscountType, setPromoDiscountType] = useState<PromoDiscountType>('PERCENTAGE');
  const [promoDiscountValue, setPromoDiscountValue] = useState('');
  const [promoUsageLimit, setPromoUsageLimit] = useState('');
  const [promoExpiresAt, setPromoExpiresAt] = useState('');
  const [promoFormErrors, setPromoFormErrors] = useState<PromoFormErrors>({});
  const [isCreatingPromo, setIsCreatingPromo] = useState(false);
  const [deactivatingPromoId, setDeactivatingPromoId] = useState<number | null>(null);

  const [optionTrimId, setOptionTrimId] = useState('1');
  const [optionTrimTitle, setOptionTrimTitle] = useState('');
  const [optionsList, setOptionsList] = useState<AdminOptionItem[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState('');
  const [isOptionFormOpen, setIsOptionFormOpen] = useState(false);
  const [editingOptionId, setEditingOptionId] = useState<number | null>(null);
  const [optionCategory, setOptionCategory] = useState<ConfiguratorOptionCategory>('OPTIONS');
  const [optionSubCategory, setOptionSubCategory] = useState('');
  const [optionName, setOptionName] = useState('');
  const [optionPrice, setOptionPrice] = useState('');
  const [optionAssetUrl, setOptionAssetUrl] = useState('');
  const [optionGroup, setOptionGroup] = useState('extra');
  const [optionVisualCode, setOptionVisualCode] = useState('');
  const [optionRequiredVisualCode, setOptionRequiredVisualCode] = useState('');
  const [optionAvailable, setOptionAvailable] = useState(true);
  const [optionFactoryDefault, setOptionFactoryDefault] = useState(false);
  const [optionFormErrors, setOptionFormErrors] = useState<OptionFormErrors>({});
  const [isSavingOption, setIsSavingOption] = useState(false);
  const [deletingOptionId, setDeletingOptionId] = useState<number | null>(null);

  const sortedApplications = useMemo(() => {
    const direction = sortOrder === 'newest' ? -1 : 1;
    return [...applications].sort(
      (a, b) =>
        direction *
        (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id),
    );
  }, [applications, sortOrder]);

  const sortedTestDrives = useMemo(() => {
    const direction = sortOrder === 'newest' ? -1 : 1;
    return [...testDrives].sort(
      (a, b) =>
        direction *
        (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id),
    );
  }, [testDrives, sortOrder]);

  useEffect(() => {
    const controller = new AbortController();
    fetchOrders(controller.signal)
      .then(setApplications)
      .catch(loadError => {
        if (controller.signal.aborted) return;
        console.error('Не вдалося завантажити заявки:', loadError);
        setError(loadError instanceof Error && loadError.message === 'Unauthorized'
          ? 'Увійдіть у свій акаунт, щоб переглянути заявки.'
          : 'Не вдалося завантажити заявки. Спробуйте пізніше.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'test-drives') return;
    const controller = new AbortController();
    setIsLoadingTestDrives(true);
    setTestDriveError('');

    fetchUserTestDrives(controller.signal)
      .then(setTestDrives)
      .catch(loadError => {
        if (controller.signal.aborted) return;
        console.error('Не вдалося завантажити записи на тест-драйв:', loadError);
        setTestDriveError(
          loadError instanceof Error && loadError.message === 'Unauthorized'
            ? 'Недостатньо прав для перегляду записів на тест-драйв.'
            : 'Не вдалося завантажити записи на тест-драйв. Спробуйте пізніше.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingTestDrives(false);
      });

    return () => controller.abort();
  }, [isAdmin, activeTab]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'promo-codes') return;
    const controller = new AbortController();
    setIsLoadingPromos(true);
    setPromoError('');

    fetchPromoCodes(controller.signal)
      .then(setPromoCodes)
      .catch(loadError => {
        if (controller.signal.aborted) return;
        console.error('Не вдалося завантажити промокоди:', loadError);
        setPromoError(
          loadError instanceof Error && loadError.message === 'Unauthorized'
            ? 'Недостатньо прав для перегляду промокодів.'
            : 'Не вдалося завантажити промокоди. Спробуйте пізніше.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingPromos(false);
      });

    return () => controller.abort();
  }, [isAdmin, activeTab]);

  const loadOptionsForTrim = async (trimIdNumber: number, signal?: AbortSignal) => {
  setIsLoadingOptions(true);
  setOptionsError('');
  try {
    const session = await fetchConfiguratorSessionOptions(trimIdNumber, signal);
    if (signal?.aborted) return;
    setOptionTrimTitle(session.title);
    setOptionsList(session.options);
  } catch (loadError) {
    if (signal?.aborted) return;
    setOptionsError(
      loadError instanceof Error ? loadError.message : 'Не вдалося завантажити опції.',
    );
  } finally {
    if (!signal?.aborted) setIsLoadingOptions(false);
  }
};

    useEffect(() => {
      if (!isAdmin || activeTab !== 'options') return;
      const parsed = Number(optionTrimId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        setOptionsError('Вкажіть коректний ID комплектації (більше 0).');
        return;
      }
      const controller = new AbortController();
      void loadOptionsForTrim(parsed, controller.signal);
      return () => controller.abort();
    }, [isAdmin, activeTab, optionTrimId]);


  const handleStatusChange = async (orderId: number, newStatus: OrderStatus) => {
    try {
      setUpdatingId(orderId);
      const updatedOrder = await updateOrderStatus(orderId, newStatus);
      setApplications(prev => prev.map(order => order.id === orderId ? updatedOrder : order));
    } catch (err) {
      console.error('Не вдалося оновити статус:', err);
      alert('Помилка при оновленні статусу заявки');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleTestDriveStatusChange = async (testDriveId: number, newStatus: TestDriveStatus) => {
    try {
      setUpdatingTestDriveId(testDriveId);
      const updatedDrive = await updateTestDriveStatus(testDriveId, newStatus);
      setTestDrives(prev => prev.map(drive => drive.id === testDriveId ? updatedDrive : drive));
    } catch (err) {
      console.error('Не вдалося оновити статус тест-драйву:', err);
      alert('Помилка при оновленні статусу тест-драйву');
    } finally {
      setUpdatingTestDriveId(null);
    }
  };

  const resetPromoForm = () => {
    setPromoCodeInput('');
    setPromoDiscountType('PERCENTAGE');
    setPromoDiscountValue('');
    setPromoUsageLimit('');
    setPromoExpiresAt('');
    setPromoFormErrors({});
  };

  const validatePromoForm = (): PromoFormErrors => {
    const errors: PromoFormErrors = {};
    const trimmedCode = promoCodeInput.trim().toUpperCase();

    if (!trimmedCode) {
      errors.code = 'Введіть код промокоду.';
    } else if (trimmedCode.length < 3 || trimmedCode.length > 50) {
      errors.code = 'Код має містити від 3 до 50 символів.';
    } else if (!/^[A-Z0-9_-]+$/.test(trimmedCode)) {
      errors.code = 'Дозволені лише латинські літери, цифри, «-» та «_».';
    } else if (promoCodes.some(item => item.code.toUpperCase() === trimmedCode)) {
      errors.code = 'Промокод із такою назвою вже існує.';
    }

    const numericValue = Number(promoDiscountValue);
    if (!promoDiscountValue.trim() || Number.isNaN(numericValue) || numericValue <= 0) {
      errors.discountValue = 'Вкажіть коректний розмір знижки більше 0.';
    } else if (promoDiscountType === 'PERCENTAGE' && numericValue > 100) {
      errors.discountValue = 'Відсоткова знижка не може перевищувати 100%.';
    }

    if (promoUsageLimit.trim()) {
      const parsedLimit = Number(promoUsageLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit <= 0) {
        errors.usageLimit = 'Ліміт має бути цілим числом більше 0.';
      }
    }

    if (promoExpiresAt) {
      const expiryDate = new Date(`${promoExpiresAt}T23:59:59`);
      if (Number.isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
        errors.expiresAt = 'Оберіть майбутню дату завершення дії.';
      }
    }

    return errors;
  };

  const handleCreatePromoSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validatePromoForm();
    if (Object.keys(validationErrors).length > 0) {
      setPromoFormErrors(validationErrors);
      return;
    }

    try {
      setIsCreatingPromo(true);
      setPromoFormErrors({});
      const created = await createPromoCode({
        code: promoCodeInput.trim().toUpperCase(),
        discountType: promoDiscountType,
        discountValue: Number(promoDiscountValue),
        usageLimit: promoUsageLimit.trim() ? Number(promoUsageLimit) : null,
        expiresAt: promoExpiresAt ? new Date(`${promoExpiresAt}T23:59:59Z`).toISOString() : null,
      });
      setPromoCodes(prev => [created, ...prev]);
      resetPromoForm();
      setIsPromoFormOpen(false);
    } catch (err) {
      console.error('Не вдалося створити промокод:', err);
      setPromoFormErrors({
        submit: err instanceof Error ? err.message : 'Помилка при створенні промокоду.',
      });
    } finally {
      setIsCreatingPromo(false);
    }
  };

  const handleDeactivatePromo = async (promoId: number) => {
    try {
      setDeactivatingPromoId(promoId);
      const updated = await updatePromoCodeStatus(promoId, false);
      setPromoCodes(prev => prev.map(item => (item.id === promoId ? updated : item)));
    } catch (err) {
      console.error('Не вдалося деактивувати промокод:', err);
      alert(err instanceof Error ? err.message : 'Помилка при деактивації промокоду');
    } finally {
      setDeactivatingPromoId(null);
    }
  };

  const resetOptionForm = () => {
    setEditingOptionId(null);
    setOptionCategory('OPTIONS');
    setOptionSubCategory('');
    setOptionName('');
    setOptionPrice('');
    setOptionAssetUrl('');
    setOptionGroup('extra');
    setOptionVisualCode('');
    setOptionRequiredVisualCode('');
    setOptionAvailable(true);
    setOptionFactoryDefault(false);
    setOptionFormErrors({});
  };

  const openEditOption = (opt: AdminOptionItem) => {
    setEditingOptionId(opt.id);
    setOptionCategory((opt.category as ConfiguratorOptionCategory) || 'OPTIONS');
    setOptionSubCategory(opt.subCategory ?? '');
    setOptionName(opt.name);
    setOptionPrice(String(opt.priceModifier));
    setOptionAssetUrl(opt.assetUrl ?? '');
    setOptionGroup(opt.optionGroup ?? 'extra');
    setOptionVisualCode(opt.visualCode ?? '');
    setOptionRequiredVisualCode(opt.requiredVisualCode ?? '');
    setOptionAvailable(opt.isAvailable);
    setOptionFactoryDefault(opt.factoryDefault);
    setOptionFormErrors({});
    setIsOptionFormOpen(true);
  };

  const validateOptionForm = (): OptionFormErrors => {
    const errors: OptionFormErrors = {};
    const trimNum = Number(optionTrimId);
    if (!Number.isInteger(trimNum) || trimNum <= 0) {
      errors.carTrimId = 'Вкажіть коректний ID комплектації.';
    }
    if (!optionName.trim()) {
      errors.name = 'Введіть назву опції.';
    }
    const price = Number(optionPrice);
    if (optionPrice.trim() === '' || Number.isNaN(price) || price < 0) {
      errors.priceModifier = 'Ціна має бути числом 0 або більше.';
    }
    return errors;
  };

  const handleSaveOptionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = validateOptionForm();
    if (Object.keys(errors).length > 0) {
      setOptionFormErrors(errors);
      return;
    }

    const payload = {
      carTrimId: Number(optionTrimId),
      category: optionCategory,
      subCategory: optionSubCategory.trim() || null,
      name: optionName.trim(),
      priceModifier: Number(optionPrice),
      assetUrl: optionAssetUrl.trim() || null,
      optionGroup: optionGroup.trim() || null,
      visualCode: optionVisualCode.trim() || null,
      requiredVisualCode: optionRequiredVisualCode.trim() || null,
      isAvailable: optionAvailable,
      factoryDefault: optionFactoryDefault,
    };

    try {
      setIsSavingOption(true);
      setOptionFormErrors({});
      if (editingOptionId !== null) {
        const updated = await updateAdminOption(editingOptionId, payload);
        setOptionsList(prev => prev.map(item => (item.id === editingOptionId ? updated : item)));
      } else {
        const created = await createAdminOption(payload);
        setOptionsList(prev => [...prev, created]);
      }
      resetOptionForm();
      setIsOptionFormOpen(false);
    } catch (err) {
      setOptionFormErrors({
        submit: err instanceof Error ? err.message : 'Помилка збереження опції.',
      });
    } finally {
      setIsSavingOption(false);
    }
  };

  const handleDeleteOption = async (optionId: number) => {
    try {
      setDeletingOptionId(optionId);
      await deleteAdminOption(optionId);
      setOptionsList(prev => prev.filter(item => item.id !== optionId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Помилка видалення опції');
    } finally {
      setDeletingOptionId(null);
    }
  };


  return (
    <section className="applications-page">
      <header className="applications-heading">
        <Heading>
          {isAdmin
            ? activeTab === 'promo-codes'
              ? 'Промокоди'
              : activeTab === 'test-drives'
                ? 'Усі записи на тест-драйв'
                : 'Усі заявки клієнтів'
            : 'Історія та статус заявок'}
        </Heading>
        <p>
          {isAdmin
            ? activeTab === 'promo-codes'
              ? 'Перегляд списку промокодів, параметрів знижок, лімітів використання та статусів.'
              : activeTab === 'test-drives'
                ? 'Переглядайте записи клієнтів на тест-драйв, контактні дані та керуйте статусами.'
                : 'Переглядайте заявки клієнтів, їхні контактні дані та керуйте статусами.'
            : 'Тут ви можете переглянути статус ваших замовлень та запитів на покупку.'}
        </p>
      </header>

      {isAdmin && (
        <div className="admin-tabs" role="tablist" aria-label="Розділи панелі керування">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'applications'}
            className={`admin-tab ${activeTab === 'applications' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('applications')}
          >
            Заявки
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'test-drives'}
            className={`admin-tab ${activeTab === 'test-drives' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('test-drives')}
          >
            Тест-драйви
          </button>
                    <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'promo-codes'}
            className={`admin-tab ${activeTab === 'promo-codes' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('promo-codes')}
          >
            Промокоди
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'media'}
            className={`admin-tab ${activeTab === 'media' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('media')}
          >
            Медіа (2D/3D)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'options'}
            className={`admin-tab ${activeTab === 'options' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('options')}
          >
            Опції
          </button>
        </div>
      )}

      {isAdmin && activeTab === 'test-drives' ? (
        isLoadingTestDrives ? (
          <p className="applications-empty" role="status">Завантажуємо записи на тест-драйв…</p>
        ) : testDriveError ? (
          <p className="applications-error" role="alert">{testDriveError}</p>
        ) : testDrives.length > 0 ? (
          <>
            <div className="applications-toolbar">
              <label className="applications-sort">
                <span>Сортувати</span>
                <select
                  value={sortOrder}
                  onChange={event => setSortOrder(event.target.value as SortOrder)}
                >
                  {SORT_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="applications-table-wrapper">
              <table className="applications-table">
                <thead>
                  <tr>
                    <th>ID / Дата створення</th>
                    <th>Комплектація</th>
                    <th>Час тест-драйву</th>
                    <th>Клієнт</th>
                    <th>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTestDrives.map(drive => {
                    const normalizedStatus = (drive.status?.toUpperCase() || 'PENDING') as TestDriveStatus;
                    return (
                      <tr key={drive.id}>
                        <td>
                          <strong>№{drive.id}</strong>
                          <span className="table-date">{formatDate(drive.createdAt)}</span>
                        </td>
                        <td>
                          <span className="table-car-title">Комплектація #{drive.carTrimId}</span>
                        </td>
                        <td>{formatDateTime(drive.scheduledAt)}</td>
                        <td>
                          <div className="table-contact">
                            <strong>{drive.contactName || 'Клієнт'}</strong>
                            <span>{drive.contactPhone || '-'}</span>
                          </div>
                        </td>
                        <td>
                          <select
                            className={`status-select status-${normalizedStatus.toLowerCase()}`}
                            value={normalizedStatus}
                            disabled={updatingTestDriveId === drive.id}
                            onChange={e =>
                              void handleTestDriveStatusChange(drive.id, e.target.value as TestDriveStatus)
                            }
                          >
                            {(Object.keys(TEST_DRIVE_STATUS_LABELS) as TestDriveStatus[]).map(statusKey => (
                              <option key={statusKey} value={statusKey}>
                                {TEST_DRIVE_STATUS_LABELS[statusKey]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <section className="applications-empty">
            <h2>Записів на тест-драйв поки немає</h2>
          </section>
        )
      ) : isAdmin && activeTab === 'promo-codes' ? (
        <>
          <div className="promo-toolbar">
            <button
              type="button"
              className="promo-add-button"
              onClick={() => {
                if (isPromoFormOpen) {
                  resetPromoForm();
                  setIsPromoFormOpen(false);
                } else {
                  setIsPromoFormOpen(true);
                }
              }}
            >
              {isPromoFormOpen ? 'Скасувати' : '+ Додати'}
            </button>
          </div>

          {isPromoFormOpen && (
            <form className="promo-form-card" onSubmit={e => void handleCreatePromoSubmit(e)} noValidate>
              <h2>Новий промокод</h2>

              {promoFormErrors.submit && (
                <p className="applications-error" role="alert">{promoFormErrors.submit}</p>
              )}

              <div className="promo-form-grid">
                <div className="promo-field">
                  <label htmlFor="promo-code-input">Код промокоду *</label>
                  <input
                    id="promo-code-input"
                    type="text"
                    placeholder="Наприклад, SUMMER2026"
                    value={promoCodeInput}
                    onChange={e => setPromoCodeInput(e.target.value.toUpperCase())}
                  />
                  {promoFormErrors.code && (
                    <span className="promo-field-error">{promoFormErrors.code}</span>
                  )}
                </div>

                <div className="promo-field">
                  <label htmlFor="promo-discount-type">Тип знижки *</label>
                  <select
                    id="promo-discount-type"
                    value={promoDiscountType}
                    onChange={e => setPromoDiscountType(e.target.value as PromoDiscountType)}
                  >
                    <option value="PERCENTAGE">Відсоток (%)</option>
                    <option value="FIXED">Фіксована сума (₴)</option>
                  </select>
                </div>

                <div className="promo-field">
                  <label htmlFor="promo-discount-value">
                    {promoDiscountType === 'PERCENTAGE' ? 'Розмір знижки (%) *' : 'Розмір знижки (₴) *'}
                  </label>
                  <input
                    id="promo-discount-value"
                    type="number"
                    min="1"
                    max={promoDiscountType === 'PERCENTAGE' ? '100' : undefined}
                    step="any"
                    placeholder={promoDiscountType === 'PERCENTAGE' ? '10' : '50000'}
                    value={promoDiscountValue}
                    onChange={e => setPromoDiscountValue(e.target.value)}
                  />
                  {promoFormErrors.discountValue && (
                    <span className="promo-field-error">{promoFormErrors.discountValue}</span>
                  )}
                </div>

                <div className="promo-field">
                  <label htmlFor="promo-usage-limit">Ліміт використань (необов’язково)</label>
                  <input
                    id="promo-usage-limit"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Без ліміту"
                    value={promoUsageLimit}
                    onChange={e => setPromoUsageLimit(e.target.value)}
                  />
                  {promoFormErrors.usageLimit && (
                    <span className="promo-field-error">{promoFormErrors.usageLimit}</span>
                  )}
                </div>

                <div className="promo-field">
                  <label htmlFor="promo-expires-at">Дійсний до (необов’язково)</label>
                  <input
                    id="promo-expires-at"
                    type="date"
                    value={promoExpiresAt}
                    onChange={e => setPromoExpiresAt(e.target.value)}
                  />
                  {promoFormErrors.expiresAt && (
                    <span className="promo-field-error">{promoFormErrors.expiresAt}</span>
                  )}
                </div>
              </div>

              <div className="promo-form-actions">
                <button
                  type="button"
                  className="promo-cancel-button"
                  onClick={() => {
                    resetPromoForm();
                    setIsPromoFormOpen(false);
                  }}
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  className="promo-submit-button"
                  disabled={isCreatingPromo}
                >
                  {isCreatingPromo ? 'Збереження…' : 'Зберегти промокод'}
                </button>
              </div>
            </form>
          )}

          {isLoadingPromos ? (
            <p className="applications-empty" role="status">Завантажуємо промокоди…</p>
          ) : promoError ? (
            <p className="applications-error" role="alert">{promoError}</p>
          ) : promoCodes.length > 0 ? (
            <div className="applications-table-wrapper">
              <table className="applications-table promo-codes-table">
                <thead>
                  <tr>
                    <th>Код</th>
                    <th>Тип знижки</th>
                    <th>Розмір</th>
                    <th>Ліміт</th>
                    <th>Фактично використано</th>
                    <th>Дата створення</th>
                    <th>Поточний статус</th>
                    <th>Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {promoCodes.map(promo => {
                    const status = getPromoStatusLabel(promo);
                    return (
                      <tr key={promo.id}>
                        <td><strong>{promo.code}</strong></td>
                        <td>{formatDiscountType(promo.discountType)}</td>
                        <td><strong>{formatDiscountValue(promo)}</strong></td>
                        <td>{promo.usageLimit ?? 'Без ліміту'}</td>
                        <td>{promo.usedCount}</td>
                        <td>{formatDate(promo.createdAt, 'dots')}</td>
                        <td>
                          <span className={`promo-status-badge ${status.className}`}>
                            {status.label}
                          </span>
                        </td>
                        <td>
                          {promo.isActive ? (
                            <button
                              type="button"
                              className="promo-deactivate-button"
                              disabled={deactivatingPromoId === promo.id}
                              onClick={() => void handleDeactivatePromo(promo.id)}
                            >
                              {deactivatingPromoId === promo.id ? 'Деактивація…' : 'Деактивувати'}
                            </button>
                          ) : (
                            <span className="promo-action-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
                    ) : (
            <section className="applications-empty">
              <h2>Промокодів поки немає</h2>
                </section>
              )}
            </>
            ) : isAdmin && activeTab === 'options' ? (
        <>
          <div className="options-toolbar">
            <div className="options-trim-picker">
              <label htmlFor="options-trim-id">ID комплектації:</label>
              <input
                id="options-trim-id"
                type="number"
                min="1"
                value={optionTrimId}
                onChange={e => setOptionTrimId(e.target.value)}
              />
              {optionTrimTitle && <span className="options-trim-title">{optionTrimTitle}</span>}
            </div>

            <button
              type="button"
              className="promo-add-button"
              onClick={() => {
                if (isOptionFormOpen) {
                  resetOptionForm();
                  setIsOptionFormOpen(false);
                } else {
                  resetOptionForm();
                  setIsOptionFormOpen(true);
                }
              }}
            >
              {isOptionFormOpen ? 'Скасувати' : '+ Додати опцію'}
            </button>
          </div>

          {isOptionFormOpen && (
            <form className="promo-form-card" onSubmit={e => void handleSaveOptionSubmit(e)} noValidate>
              <h2>{editingOptionId !== null ? `Редагування опції #${editingOptionId}` : 'Нова опція'}</h2>
              {optionFormErrors.submit && (
                <p className="applications-error" role="alert">{optionFormErrors.submit}</p>
              )}

              <div className="options-form-grid">
                <div className="promo-field">
                  <label htmlFor="opt-name">Назва *</label>
                  <input
                    id="opt-name"
                    type="text"
                    value={optionName}
                    onChange={e => setOptionName(e.target.value)}
                  />
                  {optionFormErrors.name && <span className="promo-field-error">{optionFormErrors.name}</span>}
                </div>

                <div className="promo-field">
                  <label htmlFor="opt-category">Категорія *</label>
                  <select
                    id="opt-category"
                    value={optionCategory}
                    onChange={e => setOptionCategory(e.target.value as ConfiguratorOptionCategory)}
                  >
                    <option value="EXTERIOR">EXTERIOR</option>
                    <option value="INTERIOR">INTERIOR</option>
                    <option value="PACKAGES">PACKAGES</option>
                    <option value="OPTIONS">OPTIONS</option>
                  </select>
                </div>

                <div className="promo-field">
                  <label htmlFor="opt-price">Доплата (₴) *</label>
                  <input
                    id="opt-price"
                    type="number"
                    min="0"
                    step="any"
                    value={optionPrice}
                    onChange={e => setOptionPrice(e.target.value)}
                  />
                  {optionFormErrors.priceModifier && (
                    <span className="promo-field-error">{optionFormErrors.priceModifier}</span>
                  )}
                </div>

                <div className="promo-field">
                  <label htmlFor="opt-subcategory">Підкатегорія</label>
                  <input
                    id="opt-subcategory"
                    type="text"
                    value={optionSubCategory}
                    onChange={e => setOptionSubCategory(e.target.value)}
                  />
                </div>

                <div className="promo-field">
                  <label htmlFor="opt-group">Група (optionGroup)</label>
                  <input
                    id="opt-group"
                    type="text"
                    value={optionGroup}
                    onChange={e => setOptionGroup(e.target.value)}
                  />
                </div>

                <div className="promo-field">
                  <label htmlFor="opt-visual">Visual code</label>
                  <input
                    id="opt-visual"
                    type="text"
                    value={optionVisualCode}
                    onChange={e => setOptionVisualCode(e.target.value)}
                  />
                </div>
              </div>

              <div className="options-checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={optionAvailable}
                    onChange={e => setOptionAvailable(e.target.checked)}
                  />
                  Доступна для вибору
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={optionFactoryDefault}
                    onChange={e => setOptionFactoryDefault(e.target.checked)}
                  />
                  Заводська за замовчуванням
                </label>
              </div>

              <div className="promo-form-actions">
                <button
                  type="button"
                  className="promo-cancel-button"
                  onClick={() => {
                    resetOptionForm();
                    setIsOptionFormOpen(false);
                  }}
                >
                  Скасувати
                </button>
                <button type="submit" className="promo-submit-button" disabled={isSavingOption}>
                  {isSavingOption ? 'Збереження…' : 'Зберегти'}
                </button>
              </div>
            </form>
          )}

          {isLoadingOptions ? (
            <p className="applications-empty" role="status">Завантажуємо опції…</p>
          ) : optionsError ? (
            <p className="applications-error" role="alert">{optionsError}</p>
          ) : optionsList.length > 0 ? (
            <div className="applications-table-wrapper">
              <table className="applications-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Назва</th>
                    <th>Категорія</th>
                    <th>Доплата</th>
                    <th>Статус</th>
                    <th>Дії</th>
                  </tr>
                </thead>
                <tbody>
                  {optionsList.map(opt => (
                    <tr key={opt.id}>
                      <td>#{opt.id}</td>
                      <td>
                        <strong>{opt.name}</strong>
                        {opt.subCategory && <span className="table-date">{opt.subCategory}</span>}
                      </td>
                      <td>{opt.category}</td>
                      <td><strong>+{formatMoney(opt.priceModifier)}</strong></td>
                      <td>
                        <span className={`promo-status-badge ${opt.isAvailable ? 'promo-status-active' : 'promo-status-inactive'}`}>
                          {opt.isAvailable ? 'Активна' : 'Вимкнена'}
                        </span>
                      </td>
                      <td>
                        <div className="options-actions-cell">
                          <button
                            type="button"
                            className="options-edit-btn"
                            onClick={() => openEditOption(opt)}
                          >
                            Редагувати
                          </button>
                          <button
                            type="button"
                            className="options-delete-btn"
                            disabled={deletingOptionId === opt.id}
                            onClick={() => void handleDeleteOption(opt.id)}
                          >
                            {deletingOptionId === opt.id ? 'Видалення…' : 'Видалити'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <section className="applications-empty">
              <h2>Опцій для цієї комплектації поки немає</h2>
            </section>
          )}
        </>
      ) : isAdmin && activeTab === 'media' ? (
        <MediaManager />
      ) : (
        <>
          {createdApplicationId && (
            <p className="application-success" role="status">
              Заявку №{createdApplicationId} створено. Ми зв’яжемося з вами для уточнення деталей.
            </p>
          )}

          {isLoading ? (
            <p className="applications-empty" role="status">Завантажуємо заявки…</p>
          ) : error ? (
            <p className="applications-error" role="alert">{error}</p>
          ) : applications.length > 0 ? (
            <>
              <div className="applications-toolbar">
                <label className="applications-sort">
                  <span>Сортувати</span>
                  <select
                    value={sortOrder}
                    onChange={event => setSortOrder(event.target.value as SortOrder)}
                  >
                    {SORT_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              {isAdmin ? (
                <div className="applications-table-wrapper">
                  <table className="applications-table">
                    <thead>
                      <tr>
                        <th>ID / Дата</th>
                        <th>Автомобіль</th>
                        <th>Клієнт</th>
                        <th>Сума</th>
                        <th>Статус</th>
                        <th>Дії</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedApplications.map(app => {
                        const imageUrl = getCarImageUrl(app.imageUrl);
                        return (
                          <tr key={app.id}>
                            <td>
                              <strong>№{app.id}</strong>
                              <span className="table-date">{formatDate(app.createdAt)}</span>
                            </td>
                            <td>
                              <div className="table-car-cell">
                                <div className="table-car-thumb">
                                  {imageUrl ? <img src={imageUrl} alt={app.vehicleName} /> : <MdDirectionsCarFilled />}
                                </div>
                                <div>
                                  <span className="table-car-title">{app.vehicleName}</span>
                                  <span className="table-car-sub">{app.year ?? ''} {app.color ? `· ${app.color}` : ''}</span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="table-contact">
                                <strong>{app.contact.name || 'Клієнт'}</strong>
                                <span>{app.contact.phone || '-'}</span>
                                <span>{app.contact.email || '-'}</span>
                              </div>
                            </td>
                            <td>
                              <strong>{formatMoney(app.totalPrice)}</strong>
                            </td>
                            <td>
                              <select
                                className={`status-select status-${app.status}`}
                                value={app.status}
                                disabled={updatingId === app.id}
                                onChange={e => void handleStatusChange(app.id, e.target.value as OrderStatus)}
                              >
                                <option value="new">Нова</option>
                                <option value="in_progress">В обробці</option>
                                <option value="completed">Завершена</option>
                                <option value="cancelled">Скасована</option>
                              </select>
                            </td>
                            <td>
                              <Link to={getVehicleLink(app)} className="table-link">
                                Переглянути
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <section className="applications-list" aria-label="Ваші заявки">
                  {sortedApplications.map(application => {
                    const imageUrl = getCarImageUrl(application.imageUrl);
                    return (
                      <article className="application-card" key={application.id}>
                        <div className="application-image">
                          {imageUrl
                            ? <img src={imageUrl} alt={application.vehicleName} />
                            : <MdDirectionsCarFilled aria-hidden="true" />}
                        </div>

                        <div className="application-info">
                          <h2>{application.vehicleName}</h2>
                          <p>{application.year ?? 'Комплектація'}{application.color ? ` · Колір: ${application.color}` : ''}</p>
                          {application.selectedOptions.length > 0 && (
                            <p className="application-options">{application.selectedOptions.join(' · ')}</p>
                          )}
                        </div>

                        <div className="application-right-group">
                          <div className="application-meta">
                            <span className="application-number-label">Заявка №{application.id}</span>
                            <span className="application-date-label">від {formatDate(application.createdAt)}</span>
                            <span className={`application-status application-status-${application.status}`}>
                              {STATUS_LABELS[application.status]}
                            </span>
                          </div>

                          <div className="application-price">
                            <strong>{formatMoney(application.totalPrice)}</strong>
                            <Link to={getVehicleLink(application)}>
                              Переглянути деталі
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}
            </>
          ) : (
            <section className="applications-empty">
              <h2>{isAdmin ? 'Заявок поки немає' : 'Поки що заявок немає'}</h2>
              {!isAdmin && (
                <>
                  <p>Оберіть автомобіль і залиште заявку - вона з’явиться тут.</p>
                  <Link to="/">Перейти до каталогу</Link>
                </>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
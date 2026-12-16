import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { API_BASE_URL, createOrder, getCarImageUrls, validatePromoCode } from '../../api';
import type { OrderPaymentMethod } from '../../api';
import { getUserProfile } from '../../auth/userProfile';
import type { UserProfile } from '../../auth/userProfile';
import { useAuthModal } from '../../context/useAuthModal';
import type { CarDetailsData } from '../../types/Car';
import { formatMoney } from '../Configurator/configuration';
import { fetchCatalogSession, optionsFromSearch, verifyCatalogPrice } from '../Configurator/catalogConfiguration';
import type { CatalogOption, CatalogSession } from '../Configurator/catalogConfiguration';
import './Checkout.css';

type ContactField = keyof UserProfile;

const FIELD_LABELS: Record<ContactField, string> = {
  name: "Ім'я та прізвище",
  phone: 'Номер телефону',
  email: 'Email',
};

function readProfile(): UserProfile {
  let saved: Partial<UserProfile> = {};
  try {
    const stored = localStorage.getItem('userProfile');
    if (stored) saved = JSON.parse(stored) as Partial<UserProfile>;
  } catch (error) {
    console.error('Не вдалося прочитати контактні дані профілю:', error);
  }
  const claims = getUserProfile(localStorage.getItem('accessToken') ?? '');

  return {
    name: saved.name || claims.name,
    email: saved.email || claims.email,
    phone: saved.phone || claims.phone,
  };
}

function validateContact(field: ContactField, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return `Вкажіть ${FIELD_LABELS[field].toLocaleLowerCase('uk-UA')}.`;

  if (field === 'name' && !/^[\p{L}][\p{L}\s’'-]{1,}$/u.test(trimmed)) {
    return "Введіть ім'я та прізвище.";
  }
  if (field === 'phone') {
    const normalized = trimmed.replace(/[\s()-]/g, '');
    if (!/^(?:\+?380\d{9}|0\d{9})$/.test(normalized)) {
      return 'Введіть коректний український номер телефону.';
    }
  }
  if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Введіть коректну адресу email.';
  }
  return '';
}

export function Checkout() {
  const location = useLocation();
  return <CheckoutPage key={location.pathname + location.search} />;
}

function CheckoutPage() {
  const navigate = useNavigate();
  const { openAuthModal } = useAuthModal();
  const { id: routeCarId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const carId = routeCarId ?? searchParams.get('carId');
  const [contact, setContact] = useState<UserProfile>(readProfile);
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('cash');
  const [promoCode, setPromoCode] = useState('');
  const [promoError, setPromoError] = useState('');
  const [isCheckingPromo, setIsCheckingPromo] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [car, setCar] = useState<CarDetailsData | null>(null);
  const [carError, setCarError] = useState('');
  const [configuredCar, setConfiguredCar] = useState<{
    session: CatalogSession;
    selection: CatalogOption[];
    quote: Awaited<ReturnType<typeof verifyCatalogPrice>>;
  }>();

  const isConfiguratorOrder = searchParams.get('configured') === '1' || (!routeCarId && !carId);
  const basePrice = configuredCar?.quote.basePrice ?? car?.price ?? 0;
  const optionsPrice = configuredCar?.quote.optionsCost ?? 0;
  const total = configuredCar?.quote.totalPrice ?? basePrice;
  const finalTotal = appliedPromo ? appliedPromo.finalAmount : total;
  const ready = isConfiguratorOrder ? Boolean(configuredCar) : Boolean(car);

  useEffect(() => {
    setAppliedPromo(null);
  }, [promoCode, total]);

  useEffect(() => {
    if (isConfiguratorOrder || !carId) return;
    let active = true;
    fetch(`${API_BASE_URL}/api/cars/${carId}`, {
      headers: { Accept: 'application/json' },
    })
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<CarDetailsData>;
      })
      .then(data => {
        if (active) setCar({ ...data, galleryUrls: getCarImageUrls(data.galleryUrls) });
      })
      .catch(error => {
        console.error('Не вдалося завантажити автомобіль для заявки:', error);
        if (active) setCarError('Не вдалося завантажити авто. Поверніться до сторінки автомобіля та спробуйте ще раз.');
      });

    return () => { active = false; };
  }, [carId, isConfiguratorOrder]);

  useEffect(() => {
    if (!isConfiguratorOrder) return;
    const controller = new AbortController();
    async function loadConfiguration() {
      const session = await fetchCatalogSession(carId, controller.signal);
      const selection = optionsFromSearch(session, searchParams);
      const quote = await verifyCatalogPrice(session.trimId, selection, controller.signal);
      if (!controller.signal.aborted) setConfiguredCar({ session, selection, quote });
    }
    loadConfiguration().catch(() => {
      if (!controller.signal.aborted) setCarError('Не вдалося завантажити або перевірити збірку. Поверніться до конфігуратора.');
    });
    return () => controller.abort();
  }, [carId, isConfiguratorOrder, searchParams]);

  function updateContact(field: ContactField, value: string) {
    setContact(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
    setSubmitMessage('');
  }

  async function handleApplyPromoCode() {
    if (!ready || isCheckingPromo || isSubmitting) return;
    setPromoError('');
    setAppliedPromo(null);
    setIsCheckingPromo(true);
    try {
      const result = await validatePromoCode(promoCode, total);
      const discountAmount =
        typeof result.discountAmount === 'number' ? result.discountAmount : 0;
      const finalAmount =
        typeof result.finalAmount === 'number'
          ? result.finalAmount
          : typeof result.finalPrice === 'number'
            ? result.finalPrice
            : Math.max(0, total - discountAmount);

      setAppliedPromo({
        code: result.code ?? promoCode.trim().toUpperCase(),
        discountAmount,
        finalAmount,
      });
    } catch (error) {
      const message = error instanceof Error && error.message
        ? error.message
        : 'Недійсний промокод. Сума замовлення залишилася без змін.';
      setPromoError(message);
    } finally {
      setIsCheckingPromo(false);
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isCheckingPromo || isSubmitting) return;
    const nextErrors = Object.fromEntries(
      (Object.keys(FIELD_LABELS) as ContactField[]).map(field => [field, validateContact(field, contact[field])]),
    ) as Partial<Record<ContactField, string>>;
    setErrors(nextErrors);
    setConsentError(!hasAcceptedTerms);
    setSubmitMessage('');

    if (Object.values(nextErrors).some(Boolean) || !hasAcceptedTerms) return;
    if (!ready || carError) {
      setSubmitMessage(carError || 'Зачекайте, поки завантажаться дані автомобіля.');
      return;
    }

    if (!localStorage.getItem('accessToken')) {
      setSubmitMessage('Щоб надіслати заявку, увійдіть у свій акаунт.');
      openAuthModal();
      return;
    }

    setIsSubmitting(true);
    try {
      const application = await createOrder({
        carId: configuredCar?.session.trimId ?? car?.id ?? null,
        vehicleName: carName,
        year: car?.year ?? null,
        imageUrl: image ?? '',
        color: configuredCar?.selection.find(option => option.optionGroup === 'paint')?.name ?? '',
        selectedOptions: configuredCar?.selection.map(option => option.name) ?? [],
        selectedOptionIds: configuredCar?.selection.map(option => option.id),
        totalPrice: total,
        promoCode: appliedPromo?.code,
        paymentMethod,
        contactName: contact.name.trim(),
        contactPhone: contact.phone.trim(),
        contactEmail: contact.email.trim(),
        configurationData: null,
      });
      navigate('/profile?tab=orders', { state: { createdApplicationId: String(application.id) } });
    } catch (error) {
      console.error('Не вдалося надіслати заявку:', error);
      if (error instanceof Error && error.message === 'Unauthorized') {
        setSubmitMessage('Сесія завершилася. Увійдіть у свій акаунт і надішліть заявку ще раз.');
        openAuthModal();
      } else {
        setSubmitMessage('Не вдалося надіслати заявку. Спробуйте ще раз пізніше.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const carName = configuredCar?.session.title ?? (car ? `${car.brand} ${car.modelName} ${car.trimName}` : '');
  const image = configuredCar?.session.imageUrl ?? car?.galleryUrls?.[0];

  return (
    <main className="checkout-page">
      <div className="checkout-layout">
          <form className="checkout-form" onSubmit={submitApplication} noValidate>
            <section aria-labelledby="checkout-contact-title">
              <h1 id="checkout-contact-title">Контактні дані</h1>
              <p className="checkout-subtitle">
                {contact.name || contact.email || contact.phone
                  ? 'Перевірте дані для зв’язку — їх заповнено з вашого профілю.'
                  : 'Вкажіть дані, за якими ми зможемо з вами зв’язатися.'}
              </p>
              {(Object.keys(FIELD_LABELS) as ContactField[]).map(field => (
                <div className="checkout-field" key={field}>
                  <label htmlFor={`checkout-${field}`}>{FIELD_LABELS[field]}</label>
                  <input
                    autoComplete={field === 'name' ? 'name' : field === 'phone' ? 'tel' : 'email'}
                    id={`checkout-${field}`}
                    name={field}
                    type={field === 'email' ? 'email' : 'text'}
                    inputMode={field === 'phone' ? 'tel' : undefined}
                    value={contact[field]}
                    aria-invalid={Boolean(errors[field])}
                    aria-describedby={errors[field] ? `checkout-${field}-error` : undefined}
                    onChange={event => updateContact(field, event.target.value)}
                  />
                  {errors[field] && <span className="checkout-error" id={`checkout-${field}-error`}>{errors[field]}</span>}
                </div>
              ))}

              <div className="checkout-field checkout-promo">
                <label htmlFor="checkout-promo-code">Промокод</label>
                <div className="checkout-promo-row">
                  <input
                    id="checkout-promo-code"
                    name="promoCode"
                    type="text"
                    placeholder="Введіть промокод"
                    value={promoCode}
                    disabled={isCheckingPromo || isSubmitting}
                    aria-invalid={Boolean(promoError)}
                    aria-describedby={promoError ? 'checkout-promo-error' : undefined}
                    onChange={event => {
                      setPromoCode(event.target.value);
                      if (promoError) setPromoError('');
                    }}
                    onKeyDown={event => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void handleApplyPromoCode();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="checkout-promo-apply"
                    disabled={isCheckingPromo || isSubmitting || !ready}
                    onClick={() => void handleApplyPromoCode()}
                  >
                    {isCheckingPromo ? 'Перевірка…' : 'Застосувати'}
                  </button>
                </div>
                {promoError && (
                  <span className="checkout-promo-error" id="checkout-promo-error" role="alert" aria-live="polite">
                    {promoError}
                  </span>
                )}
              </div>
            </section>

            <fieldset className="checkout-payment">
              <legend>Спосіб оплати</legend>
              {([
                ['cash', 'Готівка'],
                ['leasing', 'Лізинг'],
                ['credit', 'Кредит'],
              ] as const).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={value}
                    checked={paymentMethod === value}
                    onChange={() => setPaymentMethod(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            <div>
              <label className="checkout-consent">
                <input
                  type="checkbox"
                  checked={hasAcceptedTerms}
                  aria-invalid={consentError}
                  aria-describedby={consentError ? 'checkout-consent-error' : undefined}
                  onChange={event => {
                    setHasAcceptedTerms(event.target.checked);
                    if (event.target.checked) setConsentError(false);
                  }}
                />
                <span>Я погоджуюсь з умовами обробки персональних даних та правилами замовлення.</span>
              </label>
              {consentError && <p id="checkout-consent-error" className="checkout-error checkout-consent-error" role="alert">Підтвердіть згоду, щоб продовжити.</p>}
            </div>

            {submitMessage && <p className="checkout-message" role="status">{submitMessage}</p>}
            <button type="submit" className="checkout-primary checkout-submit" disabled={isSubmitting || isCheckingPromo || !ready || Boolean(carError)}>
              {isSubmitting ? 'Надсилаємо заявку…' : 'Підтвердити та надіслати заявку'}
            </button>
          </form>

          <aside className="checkout-summary" aria-labelledby="checkout-summary-title">
            {image && <img className="checkout-car-image" src={image} alt={carName} />}
            <div className="checkout-summary-content">
              <h2 id="checkout-summary-title">Ваше замовлення</h2>
              <h3>{carName}</h3>
              {carError ? (
                <p className="checkout-error" role="alert">{carError}</p>
              ) : !ready ? (
                <p className="checkout-muted">Завантажуємо автомобіль…</p>
              ) : (
                <>
                  <dl className="checkout-price-lines">
                    <div><dt>Базова комплектація</dt><dd>{formatMoney(basePrice)}</dd></div>
                    <div><dt>Додаткове обладнання</dt><dd>{formatMoney(optionsPrice)}</dd></div>
                    {appliedPromo && appliedPromo.discountAmount > 0 && (
                      <div>
                        <dt>Промокод ({appliedPromo.code})</dt>
                        <dd>−{formatMoney(appliedPromo.discountAmount)}</dd>
                      </div>
                    )}
                  </dl>
                  {configuredCar && (
                    <dl className="checkout-options">
                      {configuredCar.selection.map(option => <div key={option.id}>
                        <dt>{option.subCategory ?? 'Опція'}</dt><dd>{option.name}</dd>
                      </div>)}
                    </dl>
                  )}
                  <div className="checkout-total"><strong>Разом</strong><strong>{formatMoney(finalTotal)}</strong></div>
                </>
              )}
            </div>
          </aside>
      </div>
    </main>
  );
}

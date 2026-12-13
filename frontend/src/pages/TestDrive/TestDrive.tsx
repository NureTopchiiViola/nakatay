import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { API_BASE_URL, createTestDrive, getCarImageUrls } from '../../api';
import { getUserProfile } from '../../auth/userProfile';
import { useAuthModal } from '../../context/useAuthModal';
import type { CarDetailsData } from '../../types/Car';
import { formatMoney } from '../Configurator/configuration';
import { TestDriveSlotPicker } from './TestDriveSlotPicker';
import './TestDrive.css';

function readInitialContact(): { name: string; phone: string } {
  let savedName = '';
  let savedPhone = '';
  try {
    const raw = localStorage.getItem('userProfile');
    if (raw) {
      const parsed = JSON.parse(raw) as { name?: string; phone?: string };
      savedName = parsed.name ?? '';
      savedPhone = parsed.phone ?? '';
    }
  } catch {
    // ignore storage errors
  }

  const claims = getUserProfile(localStorage.getItem('accessToken') ?? '');
  return {
    name: savedName || claims.name || '',
    phone: savedPhone || claims.phone || '',
  };
}

function validateName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "Вкажіть ім'я та прізвище.";
  if (trimmed.length > 255) return "Ім'я не може перевищувати 255 символів.";
  return '';
}

function validatePhone(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Вкажіть номер телефону.';
  if (trimmed.length > 30) return 'Номер телефону не може перевищувати 30 символів.';
  const normalized = trimmed.replace(/[\s()-]/g, '');
  if (!/^(?:\+?380\d{9}|0\d{9})$/.test(normalized)) {
    return 'Вкажіть коректний український номер телефону.';
  }
  return '';
}

export function TestDrive() {
  const { id: routeCarId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { openAuthModal } = useAuthModal();

  const carIdParam = routeCarId ?? searchParams.get('carId');
  const carTrimId = carIdParam && /^\d+$/.test(carIdParam) ? Number(carIdParam) : null;

  const initialContact = readInitialContact();
  const [contactName, setContactName] = useState(initialContact.name);
  const [contactPhone, setContactPhone] = useState(initialContact.phone);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);

  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [slotError, setSlotError] = useState('');
  const [consentError, setConsentError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [car, setCar] = useState<CarDetailsData | null>(null);
  const [loadingCar, setLoadingCar] = useState(false);
  const [carError, setCarError] = useState('');
  const [galleryIndex, setGalleryIndex] = useState(0);

  useEffect(() => {
    if (!carTrimId) return;
    let active = true;
    setLoadingCar(true);
    setCarError('');
    setGalleryIndex(0);

    fetch(`${API_BASE_URL}/api/cars/${carTrimId}`, {
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<CarDetailsData>;
      })
      .then((data) => {
        if (active) {
          setCar({ ...data, galleryUrls: getCarImageUrls(data.galleryUrls) });
        }
      })
      .catch((err) => {
        console.error('Failed to load car for test drive:', err);
        if (active) {
          setCarError('Не вдалося завантажити дані автомобіля.');
        }
      })
      .finally(() => {
        if (active) setLoadingCar(false);
      });

    return () => {
      active = false;
    };
  }, [carTrimId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextNameError = validateName(contactName);
    const nextPhoneError = validatePhone(contactPhone);
    const nextSlotError = !selectedSlot ? 'Оберіть доступну дату та тайм-слот.' : '';
    const nextConsentError = !hasAcceptedTerms
      ? 'Підтвердіть згоду з умовами обробки персональних даних.'
      : '';

    setNameError(nextNameError);
    setPhoneError(nextPhoneError);
    setSlotError(nextSlotError);
    setConsentError(nextConsentError);
    setSubmitError('');

    if (nextNameError || nextPhoneError || nextSlotError || nextConsentError) {
      return;
    }

    if (!carTrimId || !selectedSlot) {
      setSubmitError('Не обрано автомобіль або часовий слот.');
      return;
    }

    if (!localStorage.getItem('accessToken')) {
      setSubmitError('Щоб записатися на тест-драйв, увійдіть у свій акаунт.');
      openAuthModal();
      return;
    }

    setIsSubmitting(true);
    try {
      await createTestDrive({
        carTrimId,
        scheduledAt: selectedSlot,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
      });
      navigate('/profile', { state: { testDriveCreated: true } });
    } catch (err) {
      console.error('Failed to create test drive:', err);
      if (err instanceof Error && err.message === 'Unauthorized') {
        setSubmitError('Сесія завершилася. Увійдіть у свій акаунт і спробуйте ще раз.');
        openAuthModal();
      } else if (err instanceof Error && err.message) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Не вдалося створити запис на тест-драйв. Спробуйте пізніше.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const gallery = car?.galleryUrls ?? [];
  const safeGalleryIndex =
    gallery.length > 0 ? Math.min(galleryIndex, gallery.length - 1) : 0;
  const mainImage = gallery[safeGalleryIndex] ?? '';

  function handlePrevImage() {
    if (gallery.length === 0) return;
    setGalleryIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
  }

  function handleNextImage() {
    if (gallery.length === 0) return;
    setGalleryIndex((prev) => (prev + 1) % gallery.length);
  }

  return (
    <main className="td-page">
      <div className="td-layout">
        <form className="td-form" onSubmit={handleSubmit} noValidate>
          <h1 className="td-heading">Запис на тест-драйв</h1>

          {!carTrimId ? (
            <div className="td-empty">
              <p className="td-muted">Автомобіль не обрано.</p>
              <button
                type="button"
                className="td-config-btn"
                onClick={() => navigate('/')}
              >
                Перейти до каталогу
              </button>
            </div>
          ) : (
            <>
              <TestDriveSlotPicker
                carTrimId={carTrimId}
                selectedSlot={selectedSlot}
                onSelectSlot={(slot) => {
                  setSelectedSlot(slot);
                  if (slot) setSlotError('');
                }}
              />
              {slotError && (
                <p className="td-error" role="alert">
                  {slotError}
                </p>
              )}

              <div className="td-field">
                <label htmlFor="td-contact-name" className="td-sr-only">
                  Ім&apos;я та Прізвище
                </label>
                <input
                  id="td-contact-name"
                  name="contactName"
                  type="text"
                  autoComplete="name"
                  placeholder="Ім'я та Прізвище"
                  value={contactName}
                  aria-invalid={Boolean(nameError)}
                  onChange={(e) => {
                    setContactName(e.target.value);
                    setNameError('');
                    setSubmitError('');
                  }}
                />
                {nameError && (
                  <span className="td-error" role="alert">
                    {nameError}
                  </span>
                )}
              </div>

              <div className="td-field">
                <label htmlFor="td-contact-phone" className="td-sr-only">
                  Номер телефону
                </label>
                <input
                  id="td-contact-phone"
                  name="contactPhone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="Номер телефону"
                  value={contactPhone}
                  aria-invalid={Boolean(phoneError)}
                  onChange={(e) => {
                    setContactPhone(e.target.value);
                    setPhoneError('');
                    setSubmitError('');
                  }}
                />
                {phoneError && (
                  <span className="td-error" role="alert">
                    {phoneError}
                  </span>
                )}
              </div>

              <div>
                <label className="td-consent">
                  <input
                    type="checkbox"
                    checked={hasAcceptedTerms}
                    aria-invalid={Boolean(consentError)}
                    onChange={(e) => {
                      setHasAcceptedTerms(e.target.checked);
                      if (e.target.checked) setConsentError('');
                    }}
                  />
                  <span>
                    Я погоджуюсь з <u>умовами обробки персональних даних</u> та{' '}
                    <u>правилами замовлення</u>
                  </span>
                </label>
                {consentError && (
                  <p className="td-error td-consent-error" role="alert">
                    {consentError}
                  </p>
                )}
              </div>

              {submitError && (
                <p className="td-error td-submit-error" role="alert">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                className="td-submit-btn"
                disabled={isSubmitting || loadingCar || Boolean(carError)}
              >
                {isSubmitting ? 'Надсилаємо…' : 'Підтвердити запис'}
              </button>
            </>
          )}
        </form>

        <aside className="td-car-card" aria-label="Інформація про автомобіль">
          {loadingCar ? (
            <p className="td-muted td-card-pad">Завантажуємо автомобіль…</p>
          ) : carError ? (
            <p className="td-error td-card-pad" role="alert">
              {carError}
            </p>
          ) : car ? (
            <>
              <header className="td-car-header">
                <h2 className="td-car-brand">
                  {car.brand} {car.modelName}
                </h2>
                <p className="td-car-trim">{car.trimName}</p>
              </header>

              {mainImage && (
                <div className="td-gallery">
                  <div className="td-gallery-main">
                    <img src={mainImage} alt={`${car.brand} ${car.modelName}`} />
                    {gallery.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="td-gallery-arrow prev"
                          aria-label="Попереднє фото"
                          onClick={handlePrevImage}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          className="td-gallery-arrow next"
                          aria-label="Наступне фото"
                          onClick={handleNextImage}
                        >
                          ›
                        </button>
                      </>
                    )}
                  </div>
                  {gallery.length > 1 && (
                    <div className="td-gallery-thumbs">
                      {gallery.map((imgUrl, idx) => (
                        <button
                          key={`${imgUrl}-${idx}`}
                          type="button"
                          className={`td-thumb-btn ${idx === safeGalleryIndex ? 'active' : ''}`}
                          onClick={() => setGalleryIndex(idx)}
                        >
                          <img src={imgUrl} alt={`Ракурс ${idx + 1}`} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <dl className="td-specs-list">
                <div>
                  <dt>Модель</dt>
                  <dd>
                    {car.brand} {car.modelName}
                  </dd>
                </div>
                <div>
                  <dt>Рік</dt>
                  <dd>{car.year}</dd>
                </div>
                <div>
                  <dt>Двигун</dt>
                  <dd>{car.engine}</dd>
                </div>
                <div>
                  <dt>Коробка передач</dt>
                  <dd>{car.transmission}</dd>
                </div>
              </dl>

              <div className="td-price-row">{formatMoney(car.price)}</div>

              <button
                type="button"
                className="td-config-btn"
                onClick={() => navigate(`/create?carId=${car.id}`)}
              >
                Редагувати конфігурацію
              </button>
            </>
          ) : (
            <p className="td-muted td-card-pad">Оберіть автомобіль для запису.</p>
          )}
        </aside>
      </div>
    </main>
  );
}
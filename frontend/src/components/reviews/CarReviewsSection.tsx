import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { MdStar, MdStarOutline, MdClose } from 'react-icons/md';
import {
  createCarReview,
  fetchCarReviews,
  fetchOrders,
  fetchUserTestDrives,
  type CarReviewItem,
  type ReviewSourceType,
} from '../../api';
import { Button } from '../ui/Button';
import './CarReviewsSection.css';

interface CarReviewsSectionProps {
  carTrimId: number;
  carModelId?: number;
  carTitle: string;
}

interface SourceOption {
  key: string;
  sourceType: ReviewSourceType;
  id: number;
  label: string;
}

function formatUkDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function renderStars(count: number, size = 18) {
  const rounded = Math.max(0, Math.min(5, Math.round(count)));
  return Array.from({ length: 5 }, (_, idx) => {
    const filled = idx < rounded;
    return filled ? (
      <MdStar key={idx} size={size} className="review-star filled" aria-hidden="true" />
    ) : (
      <MdStarOutline key={idx} size={size} className="review-star" aria-hidden="true" />
    );
  });
}

export function CarReviewsSection({ carTrimId, carModelId, carTitle }: CarReviewsSectionProps) {
  const targetCarId = carModelId ?? carTrimId;
  const isAuthenticated = Boolean(localStorage.getItem('accessToken'));

  const [reviews, setReviews] = useState<CarReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [sourceOptions, setSourceOptions] = useState<SourceOption[]>([]);
  const [selectedSourceKey, setSelectedSourceKey] = useState<string>('');
  const [loadingSources, setLoadingSources] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadReviews = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchCarReviews(targetCarId, signal);
      if (!signal?.aborted) {
        setReviews(items);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : 'Не вдалося завантажити відгуки');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [targetCarId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadReviews(controller.signal);
    return () => controller.abort();
  }, [loadReviews]);

  const averageRating = useMemo(() => {
    if (!reviews.length) return '0.0';
    const sum = reviews.reduce((acc, item) => acc + item.rating, 0);
    return (sum / reviews.length).toFixed(1).replace(/\.0$/, '');
  }, [reviews]);

  const openReviewModal = async () => {
    setFormError(null);
    setIsModalOpen(true);

    if (!isAuthenticated) {
      setSourceOptions([]);
      setSelectedSourceKey('');
      return;
    }

    setLoadingSources(true);
    try {
      const [orders, testDrives] = await Promise.all([
        fetchOrders().catch(() => []),
        fetchUserTestDrives().catch(() => []),
      ]);

      const options: SourceOption[] = [];

      orders
        .filter((order) => order.status === 'completed' && (order.carId === null || order.carId === carTrimId || order.carId === targetCarId))
        .forEach((order) => {
          options.push({
            key: `ORDER:${order.id}`,
            sourceType: 'ORDER',
            id: order.id,
            label: `Замовлення #${order.id} — ${order.vehicleName}`,
          });
        });

      testDrives
        .filter((td) => td.status?.toUpperCase() === 'COMPLETED' && td.carTrimId === carTrimId)
        .forEach((td) => {
          options.push({
            key: `TEST_DRIVE:${td.id}`,
            sourceType: 'TEST_DRIVE',
            id: td.id,
            label: `Тест-драйв #${td.id} (${formatUkDate(td.scheduledAt)})`,
          });
        });

      setSourceOptions(options);
      setSelectedSourceKey(options[0]?.key ?? '');
    } finally {
      setLoadingSources(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isAuthenticated) {
      setFormError('Увійдіть в акаунт, щоб залишити відгук.');
      return;
    }

    const chosen = sourceOptions.find((opt) => opt.key === selectedSourceKey);
    if (!chosen) {
      setFormError('Оберіть завершене замовлення або тест-драйв для цього автомобіля.');
      return;
    }

    if (!comment.trim()) {
      setFormError('Введіть текст відгуку.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCarReview({
        carModelId: targetCarId,
        orderId: chosen.sourceType === 'ORDER' ? chosen.id : null,
        testDriveId: chosen.sourceType === 'TEST_DRIVE' ? chosen.id : null,
        rating,
        comment: comment.trim(),
      });

      const normalizedReview: CarReviewItem = {
        ...created,
        sourceType: created.sourceType ?? chosen.sourceType,
      };

      setReviews((prev) => [normalizedReview, ...prev]);
      setComment('');
      setRating(5);
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Не вдалося надіслати відгук');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="car-reviews-section" aria-labelledby="car-reviews-heading">
      <div className="car-reviews-header">
        <h2 id="car-reviews-heading" className="car-reviews-title">
          Відгуки та оцінки <span className="car-reviews-count">({reviews.length})</span>
        </h2>
      </div>

      <div className="car-reviews-summary">
        <span className="car-reviews-average">{averageRating} / 5</span>
        <div className="car-reviews-stars-row">{renderStars(Number(averageRating), 22)}</div>
      </div>

      <Button variant="solid" className="car-reviews-write-btn" onClick={openReviewModal}>
        Залишити відгук
      </Button>

      {loading && <p className="car-reviews-status">Завантаження відгуків...</p>}
      {error && <p className="car-reviews-error">{error}</p>}

      {!loading && !error && reviews.length === 0 && (
        <p className="car-reviews-status">Відгуків поки немає. Будьте першим!</p>
      )}

      {!loading && reviews.length > 0 && (
        <div className="car-reviews-list">
          {reviews.map((review) => {
            const badgeText =
              review.sourceType === 'ORDER'
                ? 'Замовлення'
                : review.sourceType === 'TEST_DRIVE'
                  ? 'Тест-драйв'
                  : null;

            return (
              <article key={review.id} className="review-card">
                <div className="review-card-top">
                  <div className="review-author-block">
                    <div className="review-avatar" aria-hidden="true">
                      {(review.authorName?.[0] ?? 'К').toUpperCase()}
                    </div>
                    <div>
                      <div className="review-author-name">{review.authorName || 'Користувач'}</div>
                      <div className="review-date">{formatUkDate(review.createdAt)}</div>
                    </div>
                  </div>

                  {badgeText && (
                    <span
                      className={`review-source-badge ${
                        review.sourceType === 'ORDER' ? 'is-order' : 'is-test-drive'
                      }`}
                    >
                      {badgeText}
                    </span>
                  )}
                </div>

                <div className="review-card-stars">{renderStars(review.rating, 18)}</div>
                <p className="review-card-comment">{review.comment}</p>
              </article>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div className="review-modal-backdrop" role="dialog" aria-modal="true" aria-label="Залишити відгук">
          <div className="review-modal">
            <div className="review-modal-header">
              <h3>Відгук про {carTitle}</h3>
              <button
                type="button"
                className="review-modal-close"
                onClick={() => setIsModalOpen(false)}
                aria-label="Закрити вікно"
              >
                <MdClose size={22} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="review-form">
              <div className="review-form-field">
                <label>Оцінка (1–5)</label>
                <div className="review-rating-picker">
                  {[1, 2, 3, 4, 5].map((starValue) => {
                    const active = starValue <= (hoverRating || rating);
                    return (
                      <button
                        key={starValue}
                        type="button"
                        className="review-star-btn"
                        onClick={() => setRating(starValue)}
                        onMouseEnter={() => setHoverRating(starValue)}
                        onMouseLeave={() => setHoverRating(0)}
                        aria-label={`${starValue} зірок`}
                      >
                        {active ? <MdStar size={26} /> : <MdStarOutline size={26} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="review-form-field">
                <label htmlFor="review-source-select">Підстава відгуку (замовлення або тест-драйв)</label>
                {loadingSources ? (
                  <p className="car-reviews-status">Пошук завершених записів...</p>
                ) : sourceOptions.length > 0 ? (
                  <select
                    id="review-source-select"
                    className="review-select"
                    value={selectedSourceKey}
                    onChange={(e) => setSelectedSourceKey(e.target.value)}
                  >
                    {sourceOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="review-source-hint">
                    Для створення відгуку потрібен завершений замовлення або тест-драйв по цьому авто.
                  </p>
                )}
              </div>

              <div className="review-form-field">
                <label htmlFor="review-comment-input">Коментар</label>
                <textarea
                  id="review-comment-input"
                  className="review-textarea"
                  rows={4}
                  placeholder="Поділіться враженнями про автомобіль..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </div>

              {formError && <p className="car-reviews-error">{formError}</p>}

              <div className="review-form-actions">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                >
                  Скасувати
                </Button>
                <Button
                  type="submit"
                  variant="solid"
                  disabled={submitting || (!loadingSources && sourceOptions.length === 0)}
                >
                  {submitting ? 'Надсилання...' : 'Опублікувати'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
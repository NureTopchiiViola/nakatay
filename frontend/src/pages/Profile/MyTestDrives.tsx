import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MdClose, MdDirectionsCarFilled } from 'react-icons/md';
import {
  fetchUserTestDrives,
  updateTestDriveStatus,
  type UserTestDriveItem,
} from '../../api';

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Очікує підтвердження',
  CONFIRMED: 'Підтверджено',
  COMPLETED: 'Завершено',
  CANCELLED: 'Скасовано',
};

function formatDate(value: string): string {
  if (!value) return 'Не вказано';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatDateTime(value: string): string {
  if (!value) return 'Не вказано';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function TestDriveCard({
  testDrive,
  onRequestCancel,
}: {
  testDrive: UserTestDriveItem;
  onRequestCancel: (item: UserTestDriveItem) => void;
}) {
  const statusKey = testDrive.status.toUpperCase();
  const canCancel = statusKey === 'PENDING' || statusKey === 'CONFIRMED';

  return (
    <article className="saved-build-card">
      {canCancel && (
        <button
          type="button"
          className="saved-build-delete"
          onClick={() => onRequestCancel(testDrive)}
          aria-label="Скасувати тест-драйв"
          title="Скасувати тест-драйв"
        >
          <MdClose size={18} />
        </button>
      )}

      <div className="saved-build-image">
        <MdDirectionsCarFilled aria-hidden="true" />
        <span>Комплектація #{testDrive.carTrimId}</span>
      </div>

      <div className="saved-build-content">
        <div className="saved-build-heading">
          <div>
            <span className="saved-build-eyebrow">ТЕСТ-ДРАЙВ</span>
            <h2>Запис #{testDrive.id}</h2>
            <p>Створено {formatDate(testDrive.createdAt)}</p>
          </div>
          <strong>{STATUS_LABELS[statusKey] ?? testDrive.status}</strong>
        </div>

        <dl className="saved-build-options">
          <div>
            <dt>Дата і час</dt>
            <dd>{formatDateTime(testDrive.scheduledAt)}</dd>
          </div>
          <div>
            <dt>Комплектація</dt>
            <dd>#{testDrive.carTrimId}</dd>
          </div>
          <div>
            <dt>Ім’я</dt>
            <dd>{testDrive.contactName || 'Не вказано'}</dd>
          </div>
          <div>
            <dt>Телефон</dt>
            <dd>{testDrive.contactPhone || 'Не вказано'}</dd>
          </div>
        </dl>

        <div className="saved-build-actions">
          <Link className="saved-build-edit" to={`/test-drive/${testDrive.carTrimId}`}>
            Записатися ще раз
          </Link>
          {canCancel && (
            <button type="button" onClick={() => onRequestCancel(testDrive)}>
              Скасувати запис
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function MyTestDrives() {
  const [testDrives, setTestDrives] = useState<UserTestDriveItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [itemToCancel, setItemToCancel] = useState<UserTestDriveItem | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const cancelDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = cancelDialogRef.current;
    if (!dialog) return;
    if (itemToCancel) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [itemToCancel]);

  useEffect(() => {
    const controller = new AbortController();

    fetchUserTestDrives(controller.signal)
      .then(setTestDrives)
      .catch(loadError => {
        if (controller.signal.aborted) return;
        console.error('Не вдалося завантажити записи на тест-драйв:', loadError);
        setError(
          loadError instanceof Error && loadError.message === 'Unauthorized'
            ? 'Увійдіть у свій акаунт, щоб переглянути записи на тест-драйв.'
            : 'Не вдалося завантажити тест-драйви. Спробуйте пізніше.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  function openCancelModal(item: UserTestDriveItem) {
    setCancelError('');
    setItemToCancel(item);
  }

  function closeCancelModal() {
    if (isCancelling) return;
    setItemToCancel(null);
    setCancelError('');
  }

  async function confirmCancel() {
    if (!itemToCancel) return;

    setIsCancelling(true);
    setCancelError('');
    try {
      const updated = await updateTestDriveStatus(itemToCancel.id, 'CANCELLED');
      setTestDrives(current =>
        current.map(item =>
          item.id === itemToCancel.id ? { ...item, status: updated.status } : item,
        ),
      );
      setItemToCancel(null);
    } catch (err) {
      console.error('Не вдалося скасувати тест-драйв:', err);
      setCancelError(
        err instanceof Error && err.message === 'Unauthorized'
          ? 'Сесія завершилася. Увійдіть у свій акаунт ще раз.'
          : 'Не вдалося скасувати запис. Спробуйте ще раз.',
      );
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <section className="my-builds-page" aria-labelledby="my-test-drives-heading">
      <header className="my-builds-heading">
        <h2 id="my-test-drives-heading">Мої тест-драйви</h2>
        <p>Переглядайте заплановані поїздки або скасовуйте записи за потреби.</p>
      </header>

      {isLoading ? (
        <p className="my-builds-state" role="status">Завантажуємо тест-драйви…</p>
      ) : error ? (
        <p className="my-builds-state my-builds-error" role="alert">{error}</p>
      ) : testDrives.length > 0 ? (
        <div className="saved-builds-list">
          {testDrives.map(item => (
            <TestDriveCard
              key={item.id}
              testDrive={item}
              onRequestCancel={openCancelModal}
            />
          ))}
        </div>
      ) : (
        <div className="my-builds-state">
          <h3>Записів на тест-драйв поки немає</h3>
          <p>Оберіть автомобіль у каталозі та забронюйте зручний час для поїздки.</p>
          <Link to="/test-drive">Записатися на тест-драйв</Link>
        </div>
      )}

      <dialog
        ref={cancelDialogRef}
        className="build-delete-dialog"
        aria-labelledby="test-drive-cancel-title"
        onCancel={event => {
          event.preventDefault();
          closeCancelModal();
        }}
        onClick={event => {
          if (event.target === cancelDialogRef.current) closeCancelModal();
        }}
      >
        {itemToCancel && (
          <div className="build-delete-dialog-content">
            <button
              type="button"
              className="build-delete-dialog-close"
              onClick={closeCancelModal}
              disabled={isCancelling}
              aria-label="Закрити"
            >
              <MdClose size={20} />
            </button>

            <span className="saved-build-eyebrow">ПІДТВЕРДЖЕННЯ ДІЇ</span>
            <h3 id="test-drive-cancel-title">Скасувати тест-драйв?</h3>
            <p>
              Ви дійсно хочете скасувати запис{' '}
              <strong>#{itemToCancel.id}</strong> на{' '}
              <strong>{formatDateTime(itemToCancel.scheduledAt)}</strong>?
            </p>

            {cancelError && (
              <p className="saved-build-share-error" role="alert">{cancelError}</p>
            )}

            <div className="build-delete-dialog-actions">
              <button
                type="button"
                className="build-delete-cancel"
                onClick={closeCancelModal}
                disabled={isCancelling}
              >
                Назад
              </button>
              <button
                type="button"
                className="build-delete-confirm"
                onClick={() => void confirmCancel()}
                disabled={isCancelling}
              >
                {isCancelling ? 'Скасовуємо…' : 'Скасувати запис'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
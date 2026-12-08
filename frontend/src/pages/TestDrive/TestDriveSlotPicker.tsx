import { useEffect, useMemo, useState } from 'react';
import { fetchTestDriveAvailability } from '../../api';
import type { TestDriveAvailableDate } from '../../api';
import './TestDriveSlotPicker.css';

interface TestDriveSlotPickerProps {
  carTrimId: number;
  selectedSlot: string | null;
  onSelectSlot: (slotIso: string | null) => void;
  daysAhead?: number;
}

const WEEKDAYS_UA = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const UTC_SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildSlotIso(dateStr: string, hour: number): string {
  const hh = String(hour).padStart(2, '0');
  return `${dateStr}T${hh}:00:00Z`;
}

function formatShortHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function formatMonthTitleUa(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return new Intl.DateTimeFormat('uk-UA', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function isSundayUtc(dateStr: string): boolean {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay() === 0;
}

interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  // Monday = 0 ... Sunday = 6
  const mondayOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const startGridDate = new Date(Date.UTC(year, monthIndex, 1 - mondayOffset));

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(
      Date.UTC(
        startGridDate.getUTCFullYear(),
        startGridDate.getUTCMonth(),
        startGridDate.getUTCDate() + i,
      ),
    );
    cells.push({
      dateStr: formatUtcDate(cellDate),
      dayNumber: cellDate.getUTCDate(),
      inCurrentMonth:
        cellDate.getUTCFullYear() === year && cellDate.getUTCMonth() === monthIndex,
    });
  }

  // Trim trailing all-next-month row if unnecessary
  const lastRow = cells.slice(35);
  if (lastRow.every((c) => !c.inCurrentMonth)) {
    return cells.slice(0, 35);
  }
  return cells;
}

export function TestDriveSlotPicker({
  carTrimId,
  selectedSlot,
  onSelectSlot,
  daysAhead = 25,
}: TestDriveSlotPickerProps) {
  const [availableDates, setAvailableDates] = useState<TestDriveAvailableDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const now = useMemo(() => new Date(), []);
  const minMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => ({
    year: now.getUTCFullYear(),
    month: now.getUTCMonth(),
  }));

  const { fromDate, toDate, allowedDateSet } = useMemo(() => {
    const safeDays = Math.max(1, Math.min(daysAhead, 30));
    const start = new Date();
    const fromStr = formatUtcDate(start);
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + safeDays),
    );
    const toStr = formatUtcDate(end);

    const set = new Set<string>();
    for (let i = 0; i <= safeDays; i += 1) {
      const d = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i),
      );
      set.add(formatUtcDate(d));
    }

    return { fromDate: fromStr, toDate: toStr, allowedDateSet: set };
  }, [daysAhead]);

  useEffect(() => {
    if (!carTrimId || carTrimId <= 0) return;

    const controller = new AbortController();
    setLoading(true);
    setError('');

    fetchTestDriveAvailability(carTrimId, fromDate, toDate, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const dates = data.availableDates ?? [];
        setAvailableDates(dates);

        const firstAvailable = dates.find((d) => d.availableSlots.length > 0)?.date ?? '';
        setSelectedDate((prev) => {
          if (prev && allowedDateSet.has(prev) && !isSundayUtc(prev)) return prev;
          return firstAvailable;
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('Failed to load test drive availability:', err);
        setError('Не вдалося завантажити доступні дати та слоти.');
        setAvailableDates([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [carTrimId, fromDate, toDate, allowedDateSet]);

  const availableSlotsSet = useMemo(() => {
    const found = availableDates.find((item) => item.date === selectedDate);
    return new Set(found?.availableSlots ?? []);
  }, [availableDates, selectedDate]);

  const nowMs = Date.now();

  const selectableHours = useMemo(() => {
    if (!selectedDate) return [];
    return UTC_SLOT_HOURS.filter((hour) => {
      const slotIso = buildSlotIso(selectedDate, hour);
      const isPast = new Date(slotIso).getTime() <= nowMs;
      return availableSlotsSet.has(slotIso) && !isPast;
    });
  }, [selectedDate, availableSlotsSet, nowMs]);

  const selectedHour = useMemo(() => {
    if (!selectedSlot || !selectedDate) return null;
    if (!selectedSlot.startsWith(`${selectedDate}T`)) return null;
    const match = selectedSlot.match(/T(\d{2}):00:00Z$/);
    if (!match) return null;
    const h = Number(match[1]);
    return selectableHours.includes(h) ? h : null;
  }, [selectedSlot, selectedDate, selectableHours]);

  const monthCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const canGoPrevMonth = viewMonth.year * 12 + viewMonth.month > minMonthIndex;

  function handlePrevMonth() {
    if (!canGoPrevMonth) return;
    setViewMonth((prev) => {
      if (prev.month === 0) return { year: prev.year - 1, month: 11 };
      return { year: prev.year, month: prev.month - 1 };
    });
  }

  function handleNextMonth() {
    setViewMonth((prev) => {
      if (prev.month === 11) return { year: prev.year + 1, month: 0 };
      return { year: prev.year, month: prev.month + 1 };
    });
  }

  function handleSelectDateCell(cell: CalendarCell) {
    const matched = availableDates.find((d) => d.date === cell.dateStr);
    const hasSlots = Boolean(matched && matched.availableSlots.length > 0);
    const isSelectable =
      cell.inCurrentMonth &&
      allowedDateSet.has(cell.dateStr) &&
      !isSundayUtc(cell.dateStr) &&
      hasSlots;

    if (!isSelectable) return;
    setSelectedDate(cell.dateStr);
    setIsDropdownOpen(true);
    if (selectedSlot && !selectedSlot.startsWith(`${cell.dateStr}T`)) {
      onSelectSlot(null);
    }
  }

  function handlePickHour(hour: number) {
    if (!selectedDate) return;
    const slotIso = buildSlotIso(selectedDate, hour);
    onSelectSlot(selectedSlot === slotIso ? null : slotIso);
    setIsDropdownOpen(false);
  }

  return (
    <div className="td-picker">
      <div className="td-calendar" role="region" aria-label="Календар запису на тест-драйв">
        <div className="td-calendar-header">
          <button
            type="button"
            className="td-calendar-nav"
            aria-label="Попередній місяць"
            disabled={!canGoPrevMonth}
            onClick={handlePrevMonth}
          >
            ‹
          </button>
          <span className="td-calendar-month">
            {formatMonthTitleUa(viewMonth.year, viewMonth.month)}
          </span>
          <button
            type="button"
            className="td-calendar-nav"
            aria-label="Наступний місяць"
            onClick={handleNextMonth}
          >
            ›
          </button>
        </div>

        <div className="td-calendar-weekdays">
          {WEEKDAYS_UA.map((day) => (
            <span key={day} className="td-calendar-weekday">
              {day}
            </span>
          ))}
        </div>

        <div className="td-calendar-days">
          {monthCells.map((cell) => {
            const matched = availableDates.find((d) => d.date === cell.dateStr);
            const hasSlots = Boolean(matched && matched.availableSlots.length > 0);
            const isSelectable =
              cell.inCurrentMonth &&
              allowedDateSet.has(cell.dateStr) &&
              !isSundayUtc(cell.dateStr) &&
              hasSlots;
            const isSelected = selectedDate === cell.dateStr && isSelectable;
            const hasAvailableBadge =
              cell.inCurrentMonth &&
              allowedDateSet.has(cell.dateStr) &&
              !isSundayUtc(cell.dateStr) &&
              hasSlots &&
              !isSelected;

            const classes = ['td-calendar-day'];
            if (!cell.inCurrentMonth) classes.push('outside');
            if (!isSelectable && cell.inCurrentMonth) classes.push('disabled');
            if (hasAvailableBadge) classes.push('highlighted');
            if (isSelected) classes.push('selected');

            return (
              <button
                key={cell.dateStr}
                type="button"
                className={classes.join(' ')}
                disabled={!isSelectable}
                onClick={() => handleSelectDateCell(cell)}
              >
                {cell.dayNumber}
              </button>
            );
          })}
        </div>
      </div>

      {loading && <p className="td-picker-hint">Завантажуємо доступні слоти…</p>}
      {error && (
        <p className="td-picker-error" role="alert">
          {error}
        </p>
      )}

      <div className="td-slots-block">
        <span className="td-slots-label">Тайм-слоти:</span>

        <button
          type="button"
          className="td-slot-select-trigger"
          aria-expanded={isDropdownOpen}
          disabled={!selectedDate || selectableHours.length === 0}
          onClick={() => setIsDropdownOpen((prev) => !prev)}
        >
          <span>
            {selectedHour !== null
              ? formatShortHourLabel(selectedHour)
              : selectableHours.length > 0
                ? formatShortHourLabel(selectableHours[0])
                : 'Немає вільних слотів'}
          </span>
          <span className="td-slot-chevron" aria-hidden="true">
            {isDropdownOpen ? '⌃' : '⌄'}
          </span>
        </button>

        {isDropdownOpen && selectedDate && selectableHours.length > 0 && (
          <div className="td-slot-dropdown-list" role="listbox" aria-label="Доступні тайм-слоти">
            {selectableHours.map((hour) => {
              const active = selectedHour === hour;
              return (
                <button
                  key={hour}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`td-slot-option ${active ? 'active' : ''}`}
                  onClick={() => handlePickHour(hour)}
                >
                  {formatShortHourLabel(hour)}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
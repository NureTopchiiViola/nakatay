package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.response.TestDriveAvailabilityResponse;
import com.nakatay.backend.dto.response.TestDriveAvailabilityResponse.AvailableDate;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class TestDriveAvailabilityService {

    private static final LocalTime OPENING_TIME = LocalTime.of(9, 0);
    private static final LocalTime CLOSING_TIME = LocalTime.of(18, 0);
    private static final int SLOT_DURATION_MINUTES = 60;
    private static final int MAX_DATE_RANGE_DAYS = 31;

    private final CarTrimRepository carTrimRepository;
    private final TestDriveRepository testDriveRepository;

    public TestDriveAvailabilityResponse getAvailability(
            Long carTrimId,
            LocalDate from,
            LocalDate to,
            Instant scheduledAt
    ) {
        validateRequest(carTrimId, from, to, scheduledAt);
        if (!carTrimRepository.existsById(carTrimId)) {
            throw new ResourceNotFoundException("Комплектацію не знайдено");
        }

        Instant now = Instant.now();
        List<AvailableDate> availableDates = from == null
                ? List.of()
                : findAvailableDates(carTrimId, from, to, now);
        Boolean scheduledAtAvailable = scheduledAt == null
                ? null
                : isFutureValidSlot(scheduledAt, now)
                    && !testDriveRepository.existsOccupiedSlot(carTrimId, scheduledAt);

        return new TestDriveAvailabilityResponse(availableDates, scheduledAt, scheduledAtAvailable);
    }

    private List<AvailableDate> findAvailableDates(Long carTrimId, LocalDate from, LocalDate to, Instant now) {
        Instant rangeStart = from.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant rangeEnd = to.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        Set<Instant> occupiedSlots = new HashSet<>(
                testDriveRepository.findOccupiedSlots(carTrimId, rangeStart, rangeEnd)
        );
        List<AvailableDate> availableDates = new ArrayList<>();

        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            if (date.getDayOfWeek() == DayOfWeek.SUNDAY) {
                continue;
            }

            List<Instant> availableSlots = new ArrayList<>();
            for (LocalTime time = OPENING_TIME; time.isBefore(CLOSING_TIME);
                 time = time.plusMinutes(SLOT_DURATION_MINUTES)) {
                Instant slot = LocalDateTime.of(date, time).toInstant(ZoneOffset.UTC);
                if (slot.isAfter(now) && !occupiedSlots.contains(slot)) {
                    availableSlots.add(slot);
                }
            }

            if (!availableSlots.isEmpty()) {
                availableDates.add(new AvailableDate(date, availableSlots));
            }
        }

        return availableDates;
    }

    private boolean isFutureValidSlot(Instant scheduledAt, Instant now) {
        LocalDateTime utcDateTime = LocalDateTime.ofInstant(scheduledAt, ZoneOffset.UTC);
        LocalTime time = utcDateTime.toLocalTime();
        return scheduledAt.isAfter(now)
                && utcDateTime.getDayOfWeek() != DayOfWeek.SUNDAY
                && !time.isBefore(OPENING_TIME)
                && time.isBefore(CLOSING_TIME)
                && time.getMinute() % SLOT_DURATION_MINUTES == 0
                && time.getSecond() == 0
                && time.getNano() == 0;
    }

    public boolean isValidFutureSlot(Instant scheduledAt) {
        return scheduledAt != null && isFutureValidSlot(scheduledAt, Instant.now());
    }

    private void validateRequest(Long carTrimId, LocalDate from, LocalDate to, Instant scheduledAt) {
        if (carTrimId == null || carTrimId <= 0) {
            throw new IllegalArgumentException("carTrimId має бути додатним числом");
        }
        if ((from == null) != (to == null)) {
            throw new IllegalArgumentException("Параметри from і to потрібно передавати разом");
        }
        if (from == null && scheduledAt == null) {
            throw new IllegalArgumentException("Передайте діапазон from/to або scheduledAt для перевірки слота");
        }
        if (from != null) {
            if (from.isBefore(LocalDate.now(ZoneOffset.UTC))) {
                throw new IllegalArgumentException("from не може бути датою в минулому");
            }
            if (from.isAfter(to)) {
                throw new IllegalArgumentException("from не може бути пізніше за to");
            }
            if (ChronoUnit.DAYS.between(from, to) >= MAX_DATE_RANGE_DAYS) {
                throw new IllegalArgumentException("Діапазон доступності не може перевищувати 31 день");
            }
        }
    }
}

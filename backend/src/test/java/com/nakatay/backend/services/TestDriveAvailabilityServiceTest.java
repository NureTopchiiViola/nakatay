package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TestDriveAvailabilityServiceTest {

    private CarTrimRepository carTrimRepository;
    private TestDriveRepository testDriveRepository;
    private TestDriveAvailabilityService availabilityService;

    @BeforeEach
    void setUp() {
        carTrimRepository = mock(CarTrimRepository.class);
        testDriveRepository = mock(TestDriveRepository.class);
        availabilityService = new TestDriveAvailabilityService(carTrimRepository, testDriveRepository);
        when(carTrimRepository.existsById(1L)).thenReturn(true);
    }

    @Test
    void returnsOnlyFutureWeekdaySlotsThatAreNotOccupied() {
        LocalDate monday = LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        LocalDate sunday = monday.minusDays(1);
        Instant occupiedNineAm = monday.atTime(9, 0).toInstant(ZoneOffset.UTC);
        when(testDriveRepository.findOccupiedSlots(eq(1L), any(Instant.class), any(Instant.class)))
                .thenReturn(List.of(occupiedNineAm));

        var response = availabilityService.getAvailability(1L, sunday, monday, null);

        assertEquals(1, response.availableDates().size());
        assertEquals(monday, response.availableDates().get(0).date());
        assertEquals(8, response.availableDates().get(0).availableSlots().size());
        assertEquals(monday.atTime(10, 0).toInstant(ZoneOffset.UTC),
                response.availableDates().get(0).availableSlots().get(0));
        assertEquals(monday.atTime(17, 0).toInstant(ZoneOffset.UTC),
                response.availableDates().get(0).availableSlots().get(7));
        verify(testDriveRepository).findOccupiedSlots(eq(1L), any(Instant.class), any(Instant.class));
    }

    @Test
    void checksAvailabilityForASelectedSlotAndRejectsTimesOutsideTheSchedule() {
        LocalDate monday = LocalDate.now(ZoneOffset.UTC).with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        Instant nineAm = monday.atTime(9, 0).toInstant(ZoneOffset.UTC);
        Instant tenAm = monday.atTime(10, 0).toInstant(ZoneOffset.UTC);
        Instant sixPm = monday.atTime(18, 0).toInstant(ZoneOffset.UTC);
        when(testDriveRepository.existsOccupiedSlot(1L, nineAm)).thenReturn(true);

        var occupied = availabilityService.getAvailability(1L, null, null, nineAm);
        var available = availabilityService.getAvailability(1L, null, null, tenAm);
        var outsideBusinessHours = availabilityService.getAvailability(1L, null, null, sixPm);

        assertEquals(Boolean.FALSE, occupied.scheduledAtAvailable());
        assertEquals(Boolean.TRUE, available.scheduledAtAvailable());
        assertEquals(Boolean.FALSE, outsideBusinessHours.scheduledAtAvailable());
        verify(testDriveRepository).existsOccupiedSlot(1L, nineAm);
        verify(testDriveRepository).existsOccupiedSlot(1L, tenAm);
    }

    @Test
    void rejectsIncompleteDateRange() {
        assertThrows(IllegalArgumentException.class,
                () -> availabilityService.getAvailability(1L, LocalDate.now(ZoneOffset.UTC), null, null));
    }

    @Test
    void rejectsUnknownTrim() {
        when(carTrimRepository.existsById(2L)).thenReturn(false);

        assertThrows(ResourceNotFoundException.class,
                () -> availabilityService.getAvailability(2L, null, null,
                        LocalDate.now(ZoneOffset.UTC).plusDays(1).atTime(9, 0).toInstant(ZoneOffset.UTC)));
    }
}

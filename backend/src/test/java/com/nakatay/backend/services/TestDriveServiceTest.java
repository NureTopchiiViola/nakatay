package com.nakatay.backend.services;

import com.nakatay.backend.dto.request.CreateTestDriveRequest;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.TestDrive;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class TestDriveServiceTest {

    private CarTrimRepository carTrimRepository;
    private TestDriveRepository testDriveRepository;
    private TestDriveAvailabilityService availabilityService;
    private TestDriveService testDriveService;
    private final CarTrim carTrim = new CarTrim();
    private final User user = User.builder().id(10L).build();

    @BeforeEach
    void setUp() {
        carTrimRepository = mock(CarTrimRepository.class);
        testDriveRepository = mock(TestDriveRepository.class);
        availabilityService = mock(TestDriveAvailabilityService.class);
        testDriveService = new TestDriveService(carTrimRepository, testDriveRepository, availabilityService);
        carTrim.setId(5L);
        when(carTrimRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(carTrim));
    }

    @Test
    void createsBookingForAnAvailableSlotAndAuthenticatedUser() {
        Instant scheduledAt = nextMondayAtTen();
        when(availabilityService.isValidFutureSlot(scheduledAt)).thenReturn(true);
        when(testDriveRepository.existsOccupiedSlot(5L, scheduledAt)).thenReturn(false);
        when(testDriveRepository.save(any(TestDrive.class))).thenAnswer(invocation -> {
            TestDrive saved = invocation.getArgument(0);
            saved.setId(42L);
            saved.setCreatedAt(OffsetDateTime.now(ZoneOffset.UTC));
            return saved;
        });

        var response = testDriveService.createTestDrive(user,
                new CreateTestDriveRequest(5L, scheduledAt, "Олена Коваль", "+380 (67) 123 45 67"));

        assertEquals(42L, response.id());
        assertEquals(5L, response.carTrimId());
        assertEquals(scheduledAt, response.scheduledAt());
        assertEquals("PENDING", response.status());
        assertEquals("Олена Коваль", response.contactName());
        assertEquals("+380 (67) 123 45 67", response.contactPhone());
        verify(carTrimRepository).findByIdForUpdate(5L);
        verify(testDriveRepository).existsOccupiedSlot(5L, scheduledAt);
        verify(testDriveRepository).save(any(TestDrive.class));
    }

    @Test
    void rejectsAlreadyOccupiedSlotWithoutSaving() {
        Instant scheduledAt = nextMondayAtTen();
        when(availabilityService.isValidFutureSlot(scheduledAt)).thenReturn(true);
        when(testDriveRepository.existsOccupiedSlot(5L, scheduledAt)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> testDriveService.createTestDrive(user,
                        new CreateTestDriveRequest(5L, scheduledAt, "Олена Коваль", "0671234567")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(testDriveRepository, never()).save(any(TestDrive.class));
    }

    @Test
    void rejectsInvalidCustomerPhoneBeforeLookingUpTheTrim() {
        Instant scheduledAt = nextMondayAtTen();

        assertThrows(IllegalArgumentException.class,
                () -> testDriveService.createTestDrive(user,
                        new CreateTestDriveRequest(5L, scheduledAt, "Олена Коваль", "not-a-phone")));

        verifyNoInteractions(carTrimRepository, testDriveRepository, availabilityService);
    }

    @Test
    void rejectsSlotsOutsideTheConfiguredSchedule() {
        Instant scheduledAt = LocalDate.now(ZoneOffset.UTC)
                .with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .atTime(18, 0)
                .toInstant(ZoneOffset.UTC);
        when(availabilityService.isValidFutureSlot(scheduledAt)).thenReturn(false);

        assertThrows(IllegalArgumentException.class,
                () -> testDriveService.createTestDrive(user,
                        new CreateTestDriveRequest(5L, scheduledAt, "Олена Коваль", "0671234567")));

        verify(testDriveRepository, never()).save(any(TestDrive.class));
    }

    private Instant nextMondayAtTen() {
        return LocalDate.now(ZoneOffset.UTC)
                .with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .atTime(10, 0)
                .toInstant(ZoneOffset.UTC);
    }
}

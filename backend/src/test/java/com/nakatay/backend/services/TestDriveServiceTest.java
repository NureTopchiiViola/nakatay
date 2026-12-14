package com.nakatay.backend.services;

import com.nakatay.backend.dto.request.CreateTestDriveRequest;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Role;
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
import java.util.List;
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
    private MailService mailService;
    private TestDriveService testDriveService;
    private final CarTrim carTrim = new CarTrim();
    private final User user = User.builder().id(10L).email("client@example.com").role(Role.CLIENT).build();

    @BeforeEach
    void setUp() {
        carTrimRepository = mock(CarTrimRepository.class);
        testDriveRepository = mock(TestDriveRepository.class);
        availabilityService = mock(TestDriveAvailabilityService.class);
        mailService = mock(MailService.class);
        testDriveService = new TestDriveService(
                carTrimRepository,
                testDriveRepository,
                availabilityService,
                mailService
        );
        carTrim.setId(5L);
        carTrim.setTrimName("Comfort");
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

    @Test
    void getsOnlyTheAuthenticatedUsersTestDrives() {
        Instant scheduledAt = nextMondayAtTen();
        TestDrive testDrive = new TestDrive();
        testDrive.setId(7L);
        testDrive.setUser(user);
        testDrive.setCarTrim(carTrim);
        testDrive.setScheduledAt(scheduledAt);
        testDrive.setStatus("PENDING");
        testDrive.setContactName("Олена Коваль");
        testDrive.setContactPhone("0671234567");
        OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
        testDrive.setCreatedAt(createdAt);
        when(testDriveRepository.findAllForUser(10L))
                .thenReturn(List.of(testDrive));

        var responses = testDriveService.getTestDrives(user);

        assertEquals(1, responses.size());
        assertEquals(7L, responses.get(0).id());
        assertEquals(5L, responses.get(0).carTrimId());
        assertEquals(scheduledAt, responses.get(0).scheduledAt());
        assertEquals("PENDING", responses.get(0).status());
        assertEquals(createdAt, responses.get(0).createdAt());
        verify(testDriveRepository).findAllForUser(10L);
    }

    @Test
    void rejectsUnauthenticatedTestDriveListRequests() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> testDriveService.getTestDrives(null));

        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatusCode());
        verifyNoInteractions(testDriveRepository);
    }

    @Test
    void updatesTestDriveStatusAsAdminAndSendsEmail() {
        User admin = User.builder().id(1L).role(Role.ADMIN).build();
        Instant scheduledAt = nextMondayAtTen();

        TestDrive existing = new TestDrive();
        existing.setId(7L);
        existing.setUser(user);
        existing.setCarTrim(carTrim);
        existing.setScheduledAt(scheduledAt);
        existing.setStatus("PENDING");
        existing.setContactName("Олена Коваль");
        existing.setContactPhone("0671234567");

        when(testDriveRepository.findById(7L)).thenReturn(Optional.of(existing));
        when(testDriveRepository.save(any(TestDrive.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = testDriveService.updateTestDriveStatus(admin, 7L, "confirmed");

        assertEquals("CONFIRMED", response.status());
        verify(testDriveRepository).save(existing);
        verify(mailService).sendTestDriveStatusUpdate(
                "client@example.com",
                7L,
                "Comfort",
                scheduledAt.toString(),
                "CONFIRMED"
        );
    }

    @Test
    void rejectsTestDriveStatusUpdateForNonAdmin() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> testDriveService.updateTestDriveStatus(user, 7L, "CONFIRMED"));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verifyNoInteractions(testDriveRepository, mailService);
    }

    private Instant nextMondayAtTen() {
        return LocalDate.now(ZoneOffset.UTC)
                .with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .atTime(10, 0)
                .toInstant(ZoneOffset.UTC);
    }
}
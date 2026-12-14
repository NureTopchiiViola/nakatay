package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.request.CreateTestDriveRequest;
import com.nakatay.backend.dto.response.TestDriveResponse;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.TestDrive;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
public class TestDriveService {

    private final CarTrimRepository carTrimRepository;
    private final TestDriveRepository testDriveRepository;
    private final TestDriveAvailabilityService availabilityService;
    private final MailService mailService;

    private static final java.util.Set<String> ALLOWED_STATUSES =
        java.util.Set.of("PENDING", "CONFIRMED", "COMPLETED", "CANCELLED");

    @Transactional(readOnly = true)
    public List<TestDriveResponse> getTestDrives(User user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Потрібна авторизація");
        }

        List<TestDrive> drives = user.getRole() == com.nakatay.backend.models.Role.ADMIN
                ? testDriveRepository.findAllForAdmin()
                : testDriveRepository.findAllForUser(user.getId());

        return drives.stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public TestDriveResponse createTestDrive(User user, CreateTestDriveRequest request) {
        validateRequest(user, request);

        CarTrim carTrim = carTrimRepository.findByIdForUpdate(request.carTrimId())
                .orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));

        if (!availabilityService.isValidFutureSlot(request.scheduledAt())) {
            throw new IllegalArgumentException("Оберіть вільний майбутній слот згідно з графіком роботи");
        }
        if (testDriveRepository.existsOccupiedSlot(request.carTrimId(), request.scheduledAt())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Обраний слот уже зайнятий");
        }

        TestDrive testDrive = new TestDrive();
        testDrive.setUser(user);
        testDrive.setCarTrim(carTrim);
        testDrive.setScheduledAt(request.scheduledAt());
        testDrive.setStatus("PENDING");
        testDrive.setContactName(request.contactName().trim());
        testDrive.setContactPhone(request.contactPhone().trim());

        TestDrive saved = testDriveRepository.save(testDrive);
        return toResponse(saved);
    }

    @Transactional
    public TestDriveResponse updateTestDriveStatus(User user, Long testDriveId, String status) {
        if (user == null || user.getRole() != com.nakatay.backend.models.Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Доступ лише для адміністратора");
        }
        if (status == null || !ALLOWED_STATUSES.contains(status.trim().toUpperCase(java.util.Locale.ROOT))) {
            throw new IllegalArgumentException("Некоректний статус тест-драйву");
        }

        TestDrive testDrive = testDriveRepository.findById(testDriveId)
                .orElseThrow(() -> new ResourceNotFoundException("Запис на тест-драйв не знайдено"));

        testDrive.setStatus(status.trim().toUpperCase(java.util.Locale.ROOT));
        TestDrive saved = testDriveRepository.save(testDrive);

        String recipientEmail = saved.getUser() != null ? saved.getUser().getEmail() : null;
        String carInfo = saved.getCarTrim() != null && saved.getCarTrim().getTrimName() != null
                ? saved.getCarTrim().getTrimName()
                : "Комплектація #" + saved.getCarTrim().getId();

        mailService.sendTestDriveStatusUpdate(
                recipientEmail,
                saved.getId(),
                carInfo,
                saved.getScheduledAt().toString(),
                saved.getStatus()
        );

        return toResponse(saved);
    }

    private TestDriveResponse toResponse(TestDrive testDrive) {
        return new TestDriveResponse(
                testDrive.getId(),
                testDrive.getCarTrim().getId(),
                testDrive.getScheduledAt(),
                testDrive.getStatus(),
                testDrive.getContactName(),
                testDrive.getContactPhone(),
                testDrive.getCreatedAt()
        );
    }

    private void validateRequest(User user, CreateTestDriveRequest request) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Потрібна авторизація");
        }
        if (request == null) {
            throw new IllegalArgumentException("Дані для запису на тест-драйв обов'язкові");
        }
        if (request.carTrimId() == null || request.carTrimId() <= 0) {
            throw new IllegalArgumentException("carTrimId має бути додатним числом");
        }
        if (request.scheduledAt() == null) {
            throw new IllegalArgumentException("Час тест-драйву обов'язковий");
        }
        if (request.contactName() == null || request.contactName().isBlank()) {
            throw new IllegalArgumentException("Ім'я контактної особи обов'язкове");
        }
        if (request.contactName().trim().length() > 255) {
            throw new IllegalArgumentException("Ім'я контактної особи не може перевищувати 255 символів");
        }
        if (request.contactPhone() == null || request.contactPhone().isBlank()) {
            throw new IllegalArgumentException("Номер телефону обов'язковий");
        }

        String normalizedPhone = request.contactPhone().trim().replaceAll("[\\s()-]", "");
        if (!normalizedPhone.matches("^(?:\\+?380\\d{9}|0\\d{9})$")) {
            throw new IllegalArgumentException("Вкажіть коректний український номер телефону");
        }
        if (request.contactPhone().trim().length() > 30) {
            throw new IllegalArgumentException("Номер телефону не може перевищувати 30 символів");
        }
    }
}

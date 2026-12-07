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

    @Transactional(readOnly = true)
    public List<TestDriveResponse> getTestDrives(User user) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Потрібна авторизація");
        }

        return testDriveRepository.findAllForUser(user.getId())
                .stream()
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

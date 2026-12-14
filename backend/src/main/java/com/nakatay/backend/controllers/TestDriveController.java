package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.request.CreateTestDriveRequest;
import com.nakatay.backend.dto.response.TestDriveAvailabilityResponse;
import com.nakatay.backend.dto.response.TestDriveResponse;
import com.nakatay.backend.models.User;
import com.nakatay.backend.services.TestDriveAvailabilityService;
import com.nakatay.backend.services.TestDriveService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Tag(name = "Тест-драйви")
@RestController
@RequestMapping("/api/test-drives")
@RequiredArgsConstructor
public class TestDriveController {

    private final TestDriveAvailabilityService availabilityService;
    private final TestDriveService testDriveService;

    @Operation(summary = "Отримати список власних записів на тест-драйв")
    @GetMapping
    public List<TestDriveResponse> getTestDrives(
            @AuthenticationPrincipal User currentUser
    ) {
        return testDriveService.getTestDrives(currentUser);
    }

    @Operation(
            summary = "Створити запис на тест-драйв",
            description = """
                    Потрібна авторизація. `scheduledAt` передається як ISO-8601 UTC timestamp.
                    Слот приймається, якщо він відповідає графіку (понеділок–субота, 09:00–18:00 UTC)
                    та ще не заброньований для цієї комплектації.
                    """)
    @PostMapping
    public ResponseEntity<TestDriveResponse> createTestDrive(
            @RequestBody CreateTestDriveRequest request,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(testDriveService.createTestDrive(currentUser, request));
    }

    @Operation(
            summary = "Перевірити доступність слотів для тест-драйву",
            description = """
                    Передайте `carTrimId` та `from`/`to` (ISO dates) для списку доступних дат і слотів.
                    Для перевірки конкретного часу передайте `scheduledAt` в ISO-8601 UTC, наприклад
                    `2026-12-08T09:00:00Z`. Параметри можна поєднати в одному запиті.
                    Графік: понеділок–субота, 09:00–18:00 UTC; тривалість слота — 60 хвилин.
                    """)
    @GetMapping("/availability")
    public TestDriveAvailabilityResponse getAvailability(
            @RequestParam Long carTrimId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Instant scheduledAt
    ) {
        return availabilityService.getAvailability(carTrimId, from, to, scheduledAt);
    }

    @Operation(summary = "Оновити статус запису на тест-драйв (лише для адміністратора)")
    @PutMapping("/{id}/status")
    public TestDriveResponse updateTestDriveStatus(
            @AuthenticationPrincipal User currentUser,
            @PathVariable Long id,
            @RequestBody Map<String, String> body
    ) {
        String status = body != null ? body.get("status") : null;
        return testDriveService.updateTestDriveStatus(currentUser, id, status);
    }
}
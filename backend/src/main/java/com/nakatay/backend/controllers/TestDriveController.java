package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.response.TestDriveAvailabilityResponse;
import com.nakatay.backend.services.TestDriveAvailabilityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;

@Tag(name = "Тест-драйви")
@RestController
@RequestMapping("/api/test-drives")
@RequiredArgsConstructor
public class TestDriveController {

    private final TestDriveAvailabilityService availabilityService;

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
}

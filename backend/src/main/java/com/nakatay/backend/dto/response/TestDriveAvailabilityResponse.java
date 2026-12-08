package com.nakatay.backend.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record TestDriveAvailabilityResponse(
        List<AvailableDate> availableDates,
        Instant scheduledAt,
        Boolean scheduledAtAvailable
) {
    public record AvailableDate(LocalDate date, List<Instant> availableSlots) {
    }
}

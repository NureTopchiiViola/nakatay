package com.nakatay.backend.dto.response;

import java.time.Instant;
import java.time.OffsetDateTime;

public record TestDriveResponse(
        Long id,
        Long carTrimId,
        Instant scheduledAt,
        String status,
        String contactName,
        String contactPhone,
        OffsetDateTime createdAt
) {
}

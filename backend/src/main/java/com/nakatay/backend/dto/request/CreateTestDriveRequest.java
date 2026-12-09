package com.nakatay.backend.dto.request;

import java.time.Instant;

public record CreateTestDriveRequest(
        Long carTrimId,
        Instant scheduledAt,
        String contactName,
        String contactPhone
) {
}

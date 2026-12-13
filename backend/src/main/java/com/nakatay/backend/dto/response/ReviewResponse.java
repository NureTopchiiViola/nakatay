package com.nakatay.backend.dto.response;

import java.time.OffsetDateTime;

public record ReviewResponse(
        Long id,
        Integer rating,
        String comment,
        OffsetDateTime createdAt,
        String sourceType,
        String authorName
) {
}
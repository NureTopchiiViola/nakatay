package com.nakatay.backend.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record AiChatResponse(
        String reply,
        List<RecommendedCarDto> recommendedCars
) {
    public record RecommendedCarDto(
            Long id,
            Long trimId,
            String title,
            BigDecimal price,
            String imageUrl,
            String engine,
            String transmission
    ) {}
}
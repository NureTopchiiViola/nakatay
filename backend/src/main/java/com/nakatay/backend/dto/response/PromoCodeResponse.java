package com.nakatay.backend.dto.response;

import com.nakatay.backend.models.DiscountType;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record PromoCodeResponse(
        Long id,
        String code,
        DiscountType discountType,
        BigDecimal discountValue,
        Integer usageLimit,
        int usedCount,
        OffsetDateTime expiresAt,
        boolean isActive,
        OffsetDateTime createdAt
) {}
package com.nakatay.backend.dto.request;

import com.nakatay.backend.models.DiscountType;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record CreatePromoCodeRequest(
        String code,
        DiscountType discountType,
        BigDecimal discountValue,
        Integer usageLimit,
        OffsetDateTime expiresAt
) {}
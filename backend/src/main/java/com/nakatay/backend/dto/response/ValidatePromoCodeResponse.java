package com.nakatay.backend.dto.response;

import com.nakatay.backend.models.DiscountType;

import java.math.BigDecimal;

public record ValidatePromoCodeResponse(
        boolean valid,
        String code,
        DiscountType discountType,
        BigDecimal discountValue,
        BigDecimal discountAmount,
        BigDecimal finalAmount
) {}
package com.nakatay.backend.dto.request;

import java.math.BigDecimal;

public record ValidatePromoCodeRequest(
        String code,
        BigDecimal orderAmount
) {}
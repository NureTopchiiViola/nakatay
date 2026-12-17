package com.nakatay.backend.dto.request;

import java.math.BigDecimal;

public record SaveOptionRequest(
        Long carTrimId,
        String category,
        String subCategory,
        String name,
        BigDecimal priceModifier,
        String assetUrl,
        Boolean isAvailable,
        String optionGroup,
        String visualCode,
        Boolean factoryDefault,
        String requiredVisualCode
) {}

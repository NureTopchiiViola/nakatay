package com.nakatay.backend.dto.response;

public record CarMediaResponse(
        Long id,
        String url,
        boolean isMain
) {}

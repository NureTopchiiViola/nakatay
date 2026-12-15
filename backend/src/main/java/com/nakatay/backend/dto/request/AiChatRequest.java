package com.nakatay.backend.dto.request;

import java.util.List;

public record AiChatRequest(
        String message,
        List<ChatMessageItem> history,
        Long currentCarId,
        Long currentTrimId
) {
    public record ChatMessageItem(
            String role,
            String content
    ) {}
}
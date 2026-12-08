package com.nakatay.backend.dto.request;

public record CreateReviewRequest(
        Long carModelId,
        Long orderId,
        Long testDriveId,
        Integer rating,
        String comment
) {
}

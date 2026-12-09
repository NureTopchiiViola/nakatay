package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.request.CreateReviewRequest;
import com.nakatay.backend.dto.response.ReviewResponse;
import com.nakatay.backend.models.User;
import com.nakatay.backend.services.ReviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "Відгуки")
@RestController
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewService reviewService;

    @Operation(
            summary = "Створити відгук про автомобіль",
            description = """
                    Потрібна авторизація. `user_id` визначається з поточного користувача.
                    Тіло запиту містить `carModelId`, рейтинг від 1 до 5 та текст відгуку;
                    `orderId` і `testDriveId` передаються за наявності відповідного запису.
                    """
    )
    @PostMapping("/api/reviews")
    public ResponseEntity<ReviewResponse> createReview(
            @RequestBody CreateReviewRequest request,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(reviewService.createReview(currentUser, request));
    }

    @Operation(summary = "Отримати відгуки про автомобіль")
    @GetMapping("/api/cars/{carId}/reviews")
    public List<ReviewResponse> getReviews(@PathVariable Long carId) {
        return reviewService.getReviewsForCar(carId);
    }
}

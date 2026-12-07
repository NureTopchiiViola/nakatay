package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.response.ReviewResponse;
import com.nakatay.backend.services.ReviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "Відгуки")
@RestController
@RequestMapping("/api/cars/{carId}/reviews")
@RequiredArgsConstructor
public class ReviewController {

    private final ReviewService reviewService;

    @Operation(summary = "Отримати відгуки про автомобіль")
    @GetMapping
    public List<ReviewResponse> getReviews(@PathVariable Long carId) {
        return reviewService.getReviewsForCar(carId);
    }
}

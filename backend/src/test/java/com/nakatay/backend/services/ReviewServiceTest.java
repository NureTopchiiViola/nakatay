package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.Review;
import com.nakatay.backend.repositories.CarModelRepository;
import com.nakatay.backend.repositories.ReviewRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ReviewServiceTest {

    private CarModelRepository carModelRepository;
    private ReviewRepository reviewRepository;
    private ReviewService reviewService;

    @BeforeEach
    void setUp() {
        carModelRepository = mock(CarModelRepository.class);
        reviewRepository = mock(ReviewRepository.class);
        reviewService = new ReviewService(carModelRepository, reviewRepository);
    }

    @Test
    void returnsReviewsForTheRequestedCarModel() {
        CarModel carModel = new CarModel();
        carModel.setId(7L);
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel));
        OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
        Review review = new Review();
        review.setId(12L);
        review.setRating(5);
        review.setComment("Чудовий автомобіль");
        review.setCreatedAt(createdAt);
        when(reviewRepository.findForCarModel(7L)).thenReturn(List.of(review));

        var responses = reviewService.getReviewsForCar(7L);

        assertEquals(1, responses.size());
        assertEquals(12L, responses.get(0).id());
        assertEquals(5, responses.get(0).rating());
        assertEquals("Чудовий автомобіль", responses.get(0).comment());
        assertEquals(createdAt, responses.get(0).createdAt());
        verify(reviewRepository).findForCarModel(7L);
    }

    @Test
    void returnsNotFoundForMissingOrDeletedCarModel() {
        when(carModelRepository.findById(7L)).thenReturn(Optional.empty());
        CarModel deletedCarModel = new CarModel();
        deletedCarModel.setId(8L);
        deletedCarModel.setDeleted(true);
        when(carModelRepository.findById(8L)).thenReturn(Optional.of(deletedCarModel));

        assertThrows(ResourceNotFoundException.class, () -> reviewService.getReviewsForCar(7L));
        assertThrows(ResourceNotFoundException.class, () -> reviewService.getReviewsForCar(8L));
        verifyNoInteractions(reviewRepository);
    }
}

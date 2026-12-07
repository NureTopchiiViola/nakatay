package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.request.CreateReviewRequest;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.CustomerOrder;
import com.nakatay.backend.models.Review;
import com.nakatay.backend.models.TestDrive;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarModelRepository;
import com.nakatay.backend.repositories.OrderRepository;
import com.nakatay.backend.repositories.ReviewRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ReviewServiceTest {

    private CarModelRepository carModelRepository;
    private OrderRepository orderRepository;
    private ReviewRepository reviewRepository;
    private TestDriveRepository testDriveRepository;
    private ReviewService reviewService;

    @BeforeEach
    void setUp() {
        carModelRepository = mock(CarModelRepository.class);
        orderRepository = mock(OrderRepository.class);
        reviewRepository = mock(ReviewRepository.class);
        testDriveRepository = mock(TestDriveRepository.class);
        reviewService = new ReviewService(carModelRepository, orderRepository, reviewRepository, testDriveRepository);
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

    @Test
    void createsReviewForAuthenticatedUser() {
        User user = User.builder().id(10L).build();
        CarModel carModel = carModel(7L);
        OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel));
        when(reviewRepository.save(any(Review.class))).thenAnswer(invocation -> {
            Review review = invocation.getArgument(0);
            review.setId(13L);
            review.setCreatedAt(createdAt);
            return review;
        });

        var response = reviewService.createReview(user,
                new CreateReviewRequest(7L, null, null, 5, "  Чудовий автомобіль  "));

        assertEquals(13L, response.id());
        assertEquals(5, response.rating());
        assertEquals("Чудовий автомобіль", response.comment());
        assertEquals(createdAt, response.createdAt());
        verify(reviewRepository).save(any(Review.class));
    }

    @Test
    void rejectsInvalidRatingBeforeReadingOrSaving() {
        User user = User.builder().id(10L).build();

        assertThrows(IllegalArgumentException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, null, 6, "Review")));

        verifyNoInteractions(carModelRepository, orderRepository, reviewRepository, testDriveRepository);
    }

    @Test
    void rejectsAnOrderOwnedByAnotherUser() {
        User user = User.builder().id(10L).build();
        User otherUser = User.builder().id(11L).build();
        CustomerOrder order = new CustomerOrder();
        order.setUser(otherUser);
        order.setCarTrim(carTrimFor(carModel(7L)));
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(orderRepository.findById(4L)).thenReturn(Optional.of(order));

        assertThrows(ResourceNotFoundException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, null, 5, "Review")));

        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsATestDriveOwnedByAnotherUser() {
        User user = User.builder().id(10L).build();
        User otherUser = User.builder().id(11L).build();
        TestDrive testDrive = new TestDrive();
        testDrive.setUser(otherUser);
        testDrive.setCarTrim(carTrimFor(carModel(7L)));
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(testDriveRepository.findById(5L)).thenReturn(Optional.of(testDrive));

        assertThrows(ResourceNotFoundException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, 5L, 5, "Review")));

        verify(reviewRepository, never()).save(any(Review.class));
    }

    private CarModel carModel(long id) {
        CarModel carModel = new CarModel();
        carModel.setId(id);
        return carModel;
    }

    private CarTrim carTrimFor(CarModel carModel) {
        CarTrim carTrim = new CarTrim();
        carTrim.setCarModel(carModel);
        return carTrim;
    }
}

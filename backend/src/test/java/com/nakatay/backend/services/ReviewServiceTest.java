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
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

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
        CustomerOrder order = orderFor(user, carModel, "COMPLETED");
        OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel));
        when(orderRepository.findByIdForReview(4L)).thenReturn(Optional.of(order));
        when(reviewRepository.existsForOrder(4L)).thenReturn(false);
        when(reviewRepository.save(any(Review.class))).thenAnswer(invocation -> {
            Review review = invocation.getArgument(0);
            review.setId(13L);
            review.setCreatedAt(createdAt);
            return review;
        });

        var response = reviewService.createReview(user,
                new CreateReviewRequest(7L, 4L, null, 5, "  Чудовий автомобіль  "));

        assertEquals(13L, response.id());
        assertEquals(5, response.rating());
        assertEquals("Чудовий автомобіль", response.comment());
        assertEquals(createdAt, response.createdAt());
        verify(orderRepository).findByIdForReview(4L);
        verify(reviewRepository).existsForOrder(4L);
        verify(reviewRepository).save(any(Review.class));
    }

    @Test
    void rejectsInvalidRatingBeforeReadingOrSaving() {
        User user = User.builder().id(10L).build();

        assertThrows(IllegalArgumentException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, null, 6, "Review")));

        verifyNoInteractions(carModelRepository, orderRepository, reviewRepository, testDriveRepository);
    }

    @Test
    void requiresExactlyOneCompletedSource() {
        User user = User.builder().id(10L).build();

        assertThrows(IllegalArgumentException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, null, 5, "Review")));
        assertThrows(IllegalArgumentException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, 5L, 5, "Review")));

        verifyNoInteractions(carModelRepository, orderRepository, reviewRepository, testDriveRepository);
    }

    @Test
    void rejectsAnOrderOwnedByAnotherUser() {
        User user = User.builder().id(10L).build();
        User otherUser = User.builder().id(11L).build();
        CustomerOrder order = orderFor(otherUser, carModel(7L), "COMPLETED");
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(orderRepository.findByIdForReview(4L)).thenReturn(Optional.of(order));

        assertThrows(ResourceNotFoundException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, null, 5, "Review")));

        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsATestDriveOwnedByAnotherUser() {
        User user = User.builder().id(10L).build();
        User otherUser = User.builder().id(11L).build();
        TestDrive testDrive = testDriveFor(otherUser, carModel(7L), "COMPLETED");
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(testDriveRepository.findByIdForReview(5L)).thenReturn(Optional.of(testDrive));

        assertThrows(ResourceNotFoundException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, 5L, 5, "Review")));

        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsOrderThatIsNotCompleted() {
        User user = User.builder().id(10L).build();
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(orderRepository.findByIdForReview(4L))
                .thenReturn(Optional.of(orderFor(user, carModel(7L), "IN_PROGRESS")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, null, 5, "Review")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsDuplicateOrderReview() {
        User user = User.builder().id(10L).build();
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(orderRepository.findByIdForReview(4L))
                .thenReturn(Optional.of(orderFor(user, carModel(7L), "COMPLETED")));
        when(reviewRepository.existsForOrder(4L)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, 4L, null, 5, "Review")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsTestDriveThatIsNotCompleted() {
        User user = User.builder().id(10L).build();
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(testDriveRepository.findByIdForReview(5L))
                .thenReturn(Optional.of(testDriveFor(user, carModel(7L), "PENDING")));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, 5L, 5, "Review")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void rejectsDuplicateTestDriveReview() {
        User user = User.builder().id(10L).build();
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel(7L)));
        when(testDriveRepository.findByIdForReview(5L))
                .thenReturn(Optional.of(testDriveFor(user, carModel(7L), "COMPLETED")));
        when(reviewRepository.existsForTestDrive(5L)).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> reviewService.createReview(user, new CreateReviewRequest(7L, null, 5L, 5, "Review")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verify(reviewRepository, never()).save(any(Review.class));
    }

    @Test
    void createsReviewForCompletedTestDrive() {
        User user = User.builder().id(10L).build();
        CarModel carModel = carModel(7L);
        TestDrive testDrive = testDriveFor(user, carModel, "COMPLETED");
        when(carModelRepository.findById(7L)).thenReturn(Optional.of(carModel));
        when(testDriveRepository.findByIdForReview(5L)).thenReturn(Optional.of(testDrive));
        when(reviewRepository.existsForTestDrive(5L)).thenReturn(false);
        when(reviewRepository.save(any(Review.class))).thenAnswer(invocation -> {
            Review review = invocation.getArgument(0);
            review.setId(14L);
            review.setCreatedAt(OffsetDateTime.now(ZoneOffset.UTC));
            return review;
        });

        var response = reviewService.createReview(user,
                new CreateReviewRequest(7L, null, 5L, 4, "Добре керується"));

        assertEquals(14L, response.id());
        assertEquals(4, response.rating());
        verify(reviewRepository).existsForTestDrive(5L);
        verify(reviewRepository).save(any(Review.class));
    }

    private CarModel carModel(long id) {
        CarModel carModel = new CarModel();
        carModel.setId(id);
        return carModel;
    }

    private CustomerOrder orderFor(User user, CarModel carModel, String status) {
        CustomerOrder order = new CustomerOrder();
        order.setUser(user);
        order.setCarTrim(carTrimFor(carModel));
        order.setStatus(status);
        return order;
    }

    private TestDrive testDriveFor(User user, CarModel carModel, String status) {
        TestDrive testDrive = new TestDrive();
        testDrive.setUser(user);
        testDrive.setCarTrim(carTrimFor(carModel));
        testDrive.setStatus(status);
        return testDrive;
    }

    private CarTrim carTrimFor(CarModel carModel) {
        CarTrim carTrim = new CarTrim();
        carTrim.setCarModel(carModel);
        return carTrim;
    }
}

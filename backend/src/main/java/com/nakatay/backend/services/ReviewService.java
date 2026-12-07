package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.request.CreateReviewRequest;
import com.nakatay.backend.dto.response.ReviewResponse;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.CustomerOrder;
import com.nakatay.backend.models.Review;
import com.nakatay.backend.models.TestDrive;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarModelRepository;
import com.nakatay.backend.repositories.OrderRepository;
import com.nakatay.backend.repositories.ReviewRepository;
import com.nakatay.backend.repositories.TestDriveRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ReviewService {

    private final CarModelRepository carModelRepository;
    private final OrderRepository orderRepository;
    private final ReviewRepository reviewRepository;
    private final TestDriveRepository testDriveRepository;

    @Transactional
    public ReviewResponse createReview(User user, CreateReviewRequest request) {
        validateRequest(user, request);

        CarModel carModel = carModelRepository.findById(request.carModelId())
                .filter(model -> !model.isDeleted())
                .orElseThrow(() -> new ResourceNotFoundException("Автомобіль не знайдено"));
        CustomerOrder order = request.orderId() == null
                ? null
                : findOrderForReview(request.orderId(), user, carModel);
        TestDrive testDrive = request.testDriveId() == null
                ? null
                : findTestDriveForReview(request.testDriveId(), user, carModel);

        Review review = new Review();
        review.setUser(user);
        review.setCarModel(carModel);
        review.setOrder(order);
        review.setTestDrive(testDrive);
        review.setRating(request.rating());
        review.setComment(request.comment().trim());

        return toResponse(reviewRepository.save(review));
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> getReviewsForCar(Long carModelId) {
        if (carModelId == null || carModelId <= 0) {
            throw new IllegalArgumentException("carId має бути додатним числом");
        }

        CarModel carModel = carModelRepository.findById(carModelId)
                .filter(model -> !model.isDeleted())
                .orElseThrow(() -> new ResourceNotFoundException("Автомобіль не знайдено"));

        return reviewRepository.findForCarModel(carModel.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private CustomerOrder findOrderForReview(Long orderId, User user, CarModel carModel) {
        if (orderId <= 0) {
            throw new IllegalArgumentException("orderId має бути додатним числом");
        }
        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Замовлення не знайдено"));
        if (order.getUser() == null || !user.getId().equals(order.getUser().getId())) {
            throw new ResourceNotFoundException("Замовлення не знайдено");
        }
        if (order.getCarTrim() == null
                || !carModel.getId().equals(order.getCarTrim().getCarModel().getId())) {
            throw new IllegalArgumentException("Замовлення не належить до цієї моделі автомобіля");
        }
        return order;
    }

    private TestDrive findTestDriveForReview(Long testDriveId, User user, CarModel carModel) {
        if (testDriveId <= 0) {
            throw new IllegalArgumentException("testDriveId має бути додатним числом");
        }
        TestDrive testDrive = testDriveRepository.findById(testDriveId)
                .orElseThrow(() -> new ResourceNotFoundException("Запис на тест-драйв не знайдено"));
        if (testDrive.getUser() == null || !user.getId().equals(testDrive.getUser().getId())) {
            throw new ResourceNotFoundException("Запис на тест-драйв не знайдено");
        }
        if (!carModel.getId().equals(testDrive.getCarTrim().getCarModel().getId())) {
            throw new IllegalArgumentException("Тест-драйв не стосується цієї моделі автомобіля");
        }
        return testDrive;
    }

    private void validateRequest(User user, CreateReviewRequest request) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Потрібна авторизація");
        }
        if (request == null) {
            throw new IllegalArgumentException("Дані відгуку обов'язкові");
        }
        if (request.carModelId() == null || request.carModelId() <= 0) {
            throw new IllegalArgumentException("carModelId має бути додатним числом");
        }
        if (request.rating() == null || request.rating() < 1 || request.rating() > 5) {
            throw new IllegalArgumentException("Рейтинг має бути від 1 до 5");
        }
        if (request.comment() == null || request.comment().isBlank()) {
            throw new IllegalArgumentException("Текст відгуку обов'язковий");
        }
        if (request.comment().trim().length() > 5000) {
            throw new IllegalArgumentException("Текст відгуку не може перевищувати 5000 символів");
        }
    }

    private ReviewResponse toResponse(Review review) {
        return new ReviewResponse(
                review.getId(),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt()
        );
    }
}

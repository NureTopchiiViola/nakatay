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
import java.util.function.BooleanSupplier;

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
        requirePositiveId(carModelId, "carId");

        CarModel carModel = carModelRepository.findById(carModelId)
                .filter(model -> !model.isDeleted())
                .orElseThrow(() -> new ResourceNotFoundException("Автомобіль не знайдено"));

        return reviewRepository.findForCarModel(carModel.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private CustomerOrder findOrderForReview(Long orderId, User user, CarModel carModel) {
        requirePositiveId(orderId, "orderId");
        CustomerOrder order = orderRepository.findByIdForReview(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Замовлення не знайдено"));
        validateReviewSource(
                user,
                carModel,
                order.getUser(),
                order.getStatus(),
                order.getCarTrim() == null ? null : order.getCarTrim().getCarModel(),
                () -> reviewRepository.existsForOrder(orderId),
                ReviewSourceType.ORDER
        );
        return order;
    }

    private TestDrive findTestDriveForReview(Long testDriveId, User user, CarModel carModel) {
        requirePositiveId(testDriveId, "testDriveId");
        TestDrive testDrive = testDriveRepository.findByIdForReview(testDriveId)
                .orElseThrow(() -> new ResourceNotFoundException("Запис на тест-драйв не знайдено"));
        validateReviewSource(
                user,
                carModel,
                testDrive.getUser(),
                testDrive.getStatus(),
                testDrive.getCarTrim() == null ? null : testDrive.getCarTrim().getCarModel(),
                () -> reviewRepository.existsForTestDrive(testDriveId),
                ReviewSourceType.TEST_DRIVE
        );
        return testDrive;
    }

    private void validateReviewSource(
            User user,
            CarModel carModel,
            User sourceUser,
            String status,
            CarModel sourceCarModel,
            BooleanSupplier reviewExists,
            ReviewSourceType sourceType) {
        if (sourceUser == null || !user.getId().equals(sourceUser.getId())) {
            throw new ResourceNotFoundException(sourceType.notFoundMessage);
        }
        if (!isCompleted(status)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, sourceType.incompleteMessage);
        }
        if (sourceCarModel == null || !carModel.getId().equals(sourceCarModel.getId())) {
            throw new IllegalArgumentException(sourceType.modelMismatchMessage);
        }
        if (reviewExists.getAsBoolean()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, sourceType.duplicateMessage);
        }
    }

    private void validateRequest(User user, CreateReviewRequest request) {
        if (user == null || user.getId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Потрібна авторизація");
        }
        if (request == null) {
            throw new IllegalArgumentException("Дані відгуку обов'язкові");
        }
        requirePositiveId(request.carModelId(), "carModelId");
        if ((request.orderId() == null) == (request.testDriveId() == null)) {
            throw new IllegalArgumentException("Вкажіть рівно один завершений orderId або testDriveId");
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

    private void requirePositiveId(Long id, String fieldName) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException(fieldName + " має бути додатним числом");
        }
    }

    private boolean isCompleted(String status) {
        return status != null && "COMPLETED".equalsIgnoreCase(status.trim());
    }

    private ReviewResponse toResponse(Review review) {
        String sourceType = null;
        if (review.getOrder() != null) {
            sourceType = "ORDER";
        } else if (review.getTestDrive() != null) {
            sourceType = "TEST_DRIVE";
        }

        String authorName = null;
        if (review.getUser() != null) {
            String first = review.getUser().getFirstName();
            String last = review.getUser().getLastName();
            String full = ((first == null ? "" : first) + " " + (last == null ? "" : last)).trim();
            authorName = full.isEmpty() ? review.getUser().getEmail() : full;
        }

        return new ReviewResponse(
                review.getId(),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt(),
                sourceType,
                authorName
        );
    }

    private enum ReviewSourceType {
        ORDER(
                "Замовлення не знайдено",
                "Відгук можна залишити лише для завершеного замовлення",
                "Замовлення не належить до цієї моделі автомобіля",
                "Для цього замовлення відгук уже залишено"
        ),
        TEST_DRIVE(
                "Запис на тест-драйв не знайдено",
                "Відгук можна залишити лише після завершення тест-драйву",
                "Тест-драйв не стосується цієї моделі автомобіля",
                "Для цього тест-драйву відгук уже залишено"
        );

        private final String notFoundMessage;
        private final String incompleteMessage;
        private final String modelMismatchMessage;
        private final String duplicateMessage;

        ReviewSourceType(
                String notFoundMessage,
                String incompleteMessage,
                String modelMismatchMessage,
                String duplicateMessage) {
            this.notFoundMessage = notFoundMessage;
            this.incompleteMessage = incompleteMessage;
            this.modelMismatchMessage = modelMismatchMessage;
            this.duplicateMessage = duplicateMessage;
        }
    }
}
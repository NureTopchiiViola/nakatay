package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.response.ReviewResponse;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.repositories.CarModelRepository;
import com.nakatay.backend.repositories.ReviewRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ReviewService {

    private final CarModelRepository carModelRepository;
    private final ReviewRepository reviewRepository;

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
                .map(review -> new ReviewResponse(
                        review.getId(),
                        review.getRating(),
                        review.getComment(),
                        review.getCreatedAt()
                ))
                .toList();
    }
}

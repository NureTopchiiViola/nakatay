package com.nakatay.backend.repositories;

import com.nakatay.backend.models.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    @Query("""
            SELECT review
            FROM Review review
            WHERE review.carModel.id = :carModelId
            ORDER BY review.createdAt DESC, review.id DESC
            """)
    List<Review> findForCarModel(@Param("carModelId") Long carModelId);
}

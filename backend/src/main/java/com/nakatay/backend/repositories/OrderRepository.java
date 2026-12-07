package com.nakatay.backend.repositories;

import com.nakatay.backend.models.CustomerOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<CustomerOrder, Long> {
    List<CustomerOrder> findAllByOrderByCreatedAtDescIdDesc();
    List<CustomerOrder> findAllByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT customerOrder FROM CustomerOrder customerOrder WHERE customerOrder.id = :orderId")
    Optional<CustomerOrder> findByIdForReview(@Param("orderId") Long orderId);
}

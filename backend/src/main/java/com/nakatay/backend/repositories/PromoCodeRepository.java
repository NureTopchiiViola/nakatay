package com.nakatay.backend.repositories;

import com.nakatay.backend.models.PromoCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface PromoCodeRepository extends JpaRepository<PromoCode, Long> {

    Optional<PromoCode> findByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCase(String code);

    List<PromoCode> findAllByOrderByCreatedAtDescIdDesc();

    @Modifying
    @Query("""
            UPDATE PromoCode p
               SET p.usedCount = p.usedCount + 1
             WHERE p.id = :id
               AND p.isActive = true
               AND (p.expiresAt IS NULL OR p.expiresAt > :now)
               AND (p.usageLimit IS NULL OR p.usedCount < p.usageLimit)
            """)
    int incrementUsedCountIfAvailable(@Param("id") Long id, @Param("now") OffsetDateTime now);
}
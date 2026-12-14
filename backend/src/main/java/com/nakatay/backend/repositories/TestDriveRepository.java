package com.nakatay.backend.repositories;

import com.nakatay.backend.models.TestDrive;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TestDriveRepository extends JpaRepository<TestDrive, Long> {

    @Query("""
            SELECT td
            FROM TestDrive td
            WHERE td.user.id = :userId
            ORDER BY td.createdAt DESC, td.id DESC
            """)
    List<TestDrive> findAllForUser(@Param("userId") Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT td FROM TestDrive td WHERE td.id = :testDriveId")
    Optional<TestDrive> findByIdForReview(@Param("testDriveId") Long testDriveId);

    @Query("""
            SELECT td.scheduledAt
            FROM TestDrive td
            WHERE td.carTrim.id = :carTrimId
              AND td.scheduledAt >= :from
              AND td.scheduledAt < :until
              AND UPPER(td.status) <> 'CANCELLED'
            """)
    List<Instant> findOccupiedSlots(
            @Param("carTrimId") Long carTrimId,
            @Param("from") Instant from,
            @Param("until") Instant until
    );

    @Query("""
            SELECT CASE WHEN COUNT(td) > 0 THEN true ELSE false END
            FROM TestDrive td
            WHERE td.carTrim.id = :carTrimId
              AND td.scheduledAt = :scheduledAt
              AND UPPER(td.status) <> 'CANCELLED'
            """)
    boolean existsOccupiedSlot(
            @Param("carTrimId") Long carTrimId,
            @Param("scheduledAt") Instant scheduledAt
    );

    @Query("""
            SELECT td
            FROM TestDrive td
            ORDER BY td.createdAt DESC, td.id DESC
            """)
    List<TestDrive> findAllForAdmin();
}

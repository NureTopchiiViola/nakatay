package com.nakatay.backend.repositories;

import com.nakatay.backend.models.CarMedia;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CarMediaRepository extends JpaRepository<CarMedia, Long> {
    @Query("""
            SELECT media FROM CarMedia media
            WHERE media.carTrim.id = :trimId
            ORDER BY media.isMain DESC, media.sortOrder ASC, media.id ASC
            """)
    List<CarMedia> findOrderedByTrimId(@Param("trimId") Long trimId);

    @Query("""
            SELECT media FROM CarMedia media
            WHERE media.carTrim.id IN :trimIds
            ORDER BY media.isMain DESC, media.sortOrder ASC, media.id ASC
            """)
    List<CarMedia> findOrderedByTrimIds(@Param("trimIds") Collection<Long> trimIds);

    Optional<CarMedia> findByIdAndCarTrim_Id(Long mediaId, Long trimId);
}

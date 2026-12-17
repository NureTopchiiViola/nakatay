package com.nakatay.backend.repositories;

import com.nakatay.backend.models.Option;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface OptionRepository extends JpaRepository<Option, Long> {
    List<Option> findByCarTrimIdAndIsAvailableTrue(Long carTrimId);
    List<Option> findByCarTrimIdOrderById(Long carTrimId);

    @Query("""
            SELECT opt FROM Option opt
            WHERE opt.carTrim.id IN :trimIds AND opt.isAvailable = true
            ORDER BY opt.carTrim.id, opt.id
            """)
    List<Option> findAvailableByCarTrimIds(@Param("trimIds") List<Long> trimIds);
}

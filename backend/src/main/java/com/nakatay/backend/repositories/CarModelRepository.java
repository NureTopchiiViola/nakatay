package com.nakatay.backend.repositories;

import com.nakatay.backend.models.CarModel;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CarModelRepository extends JpaRepository<CarModel, Long> {
}

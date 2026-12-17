package com.nakatay.backend.services;

import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.dto.request.CarFilterParams;
import com.nakatay.backend.dto.response.CarListItemResponse;
import com.nakatay.backend.dto.response.CarTrimDto;
import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.repositories.CarMediaRepository;
import com.nakatay.backend.utils.CarSearchSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CarServiceImpl implements CarService{
    private final CarTrimRepository carTrimRepository;
    private final CarMediaRepository carMediaRepository;

    @Override
    public CarTrimDto getCarById(Long trimId) {
        CarTrim trim = carTrimRepository.findByIdWithModel(trimId).orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));

        if (trim.getCarModel().isDeleted() || !trim.isAvailable()) {
            throw new ResourceNotFoundException("Автомобіль недоступний");
        }

        return new CarTrimDto(
                trim.getId(),
                trim.getCarModel().getId(),
                trim.getCarModel().getBrand(),
                trim.getCarModel().getModelName(),
                trim.getTrimName(),
                trim.getYear(),
                trim.getEngine(),
                trim.getTransmission(),
                trim.getCarModel().getBodyType(),
                trim.getCarModel().getBasePrice().add(trim.getPriceModifier()),
                trim.getGalleryUrls()
        );
    }

    @Override
    public Page<CarListItemResponse> searchCars(CarFilterParams filter, Pageable pageable) {
        Page<CarTrim> trimPage = carTrimRepository.findAll(CarSearchSpecifications.withFilters(filter), pageable);
        Map<Long, String> primaryImagesByTrimId = new LinkedHashMap<>();
        if (!trimPage.isEmpty()) {
            carMediaRepository.findOrderedByTrimIds(
                            trimPage.getContent().stream().map(CarTrim::getId).toList())
                    .forEach(media -> primaryImagesByTrimId.putIfAbsent(
                            media.getCarTrim().getId(), media.getImageUrl()));
        }

        return trimPage.map(trim -> new CarListItemResponse(
                trim.getId(),
                trim.getCarModel().getBrand() + " " + trim.getCarModel().getModelName() + " " + trim.getTrimName(),
                trim.getYear(),
                trim.getEngine(),
                trim.getTransmission(),
                trim.getCarModel().getBasePrice().add(trim.getPriceModifier()),
                primaryImagesByTrimId.getOrDefault(trim.getId(), trim.getCarModel().getMainImageUrl())
        ));
    }
}
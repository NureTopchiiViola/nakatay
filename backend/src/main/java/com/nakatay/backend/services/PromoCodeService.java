package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.request.CreatePromoCodeRequest;
import com.nakatay.backend.dto.request.ValidatePromoCodeRequest;
import com.nakatay.backend.dto.response.PromoCodeResponse;
import com.nakatay.backend.dto.response.ValidatePromoCodeResponse;
import com.nakatay.backend.models.DiscountType;
import com.nakatay.backend.models.PromoCode;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.PromoCodeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class PromoCodeService {

    private final PromoCodeRepository promoCodeRepository;

    public record AppliedPromoCode(PromoCode promoCode, BigDecimal discountAmount) {}

    @Transactional(readOnly = true)
    public ValidatePromoCodeResponse validatePromoCode(ValidatePromoCodeRequest request) {
        if (request == null || request.code() == null || request.code().isBlank()) {
            throw new IllegalArgumentException("Введіть промокод");
        }
        if (request.orderAmount() != null && request.orderAmount().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Сума замовлення не може бути від'ємною");
        }

        PromoCode promo = findAndValidateActivePromo(request.code());

        BigDecimal discountAmount = BigDecimal.ZERO;
        BigDecimal finalAmount = null;

        if (request.orderAmount() != null) {
            discountAmount = calculateDiscount(promo, request.orderAmount());
            finalAmount = request.orderAmount().subtract(discountAmount);
        }

        return new ValidatePromoCodeResponse(
                true,
                promo.getCode(),
                promo.getDiscountType(),
                promo.getDiscountValue(),
                discountAmount,
                finalAmount
        );
    }

    @Transactional
    public AppliedPromoCode applyAndConsumePromoCode(String rawCode, BigDecimal orderAmount) {
        PromoCode promo = findAndValidateActivePromo(rawCode);
        BigDecimal discountAmount = calculateDiscount(promo, orderAmount);

        int updated = promoCodeRepository.incrementUsedCountIfAvailable(promo.getId(), OffsetDateTime.now());
        if (updated == 0) {
            throw new IllegalArgumentException("Ліміт використань промокоду вичерпано");
        }

        return new AppliedPromoCode(promo, discountAmount);
    }

    @Transactional(readOnly = true)
    public List<PromoCodeResponse> getAllPromoCodes(User currentUser) {
        requireAdmin(currentUser);
        return promoCodeRepository.findAllByOrderByCreatedAtDescIdDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public PromoCodeResponse createPromoCode(User currentUser, CreatePromoCodeRequest request) {
        requireAdmin(currentUser);

        if (request == null || request.code() == null || request.code().isBlank()) {
            throw new IllegalArgumentException("Код промокоду обов'язковий");
        }
        String normalizedCode = normalizeCode(request.code());
        if (normalizedCode.length() > 50) {
            throw new IllegalArgumentException("Код промокоду не може перевищувати 50 символів");
        }
        if (promoCodeRepository.existsByCodeIgnoreCase(normalizedCode)) {
            throw new IllegalArgumentException("Промокод з таким кодом вже існує");
        }

        DiscountType type = request.discountType() != null ? request.discountType() : DiscountType.PERCENTAGE;
        if (request.discountValue() == null || request.discountValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Розмір знижки має бути більше 0");
        }
        if (type == DiscountType.PERCENTAGE && request.discountValue().compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new IllegalArgumentException("Відсоткова знижка не може перевищувати 100%");
        }
        if (request.usageLimit() != null && request.usageLimit() <= 0) {
            throw new IllegalArgumentException("Ліміт використань має бути більше 0");
        }
        if (request.expiresAt() != null && !request.expiresAt().isAfter(OffsetDateTime.now())) {
            throw new IllegalArgumentException("Дата закінчення терміну дії має бути в майбутньому");
        }

        PromoCode promo = new PromoCode();
        promo.setCode(normalizedCode);
        promo.setDiscountType(type);
        promo.setDiscountValue(request.discountValue().setScale(2, RoundingMode.HALF_UP));
        promo.setUsageLimit(request.usageLimit());
        promo.setUsedCount(0);
        promo.setExpiresAt(request.expiresAt());
        promo.setActive(true);

        return toResponse(promoCodeRepository.save(promo));
    }

    @Transactional
    public PromoCodeResponse updateStatus(User currentUser, Long promoId, boolean isActive) {
        requireAdmin(currentUser);

        PromoCode promo = promoCodeRepository.findById(promoId)
                .orElseThrow(() -> new ResourceNotFoundException("Промокод не знайдено"));

        promo.setActive(isActive);
        return toResponse(promoCodeRepository.save(promo));
    }

    private PromoCode findAndValidateActivePromo(String rawCode) {
        String normalizedCode = normalizeCode(rawCode);
        PromoCode promo = promoCodeRepository.findByCodeIgnoreCase(normalizedCode)
                .orElseThrow(() -> new IllegalArgumentException("Промокод не знайдено"));

        if (!promo.isActive()) {
            throw new IllegalArgumentException("Промокод неактивний");
        }
        if (promo.getExpiresAt() != null && !promo.getExpiresAt().isAfter(OffsetDateTime.now())) {
            throw new IllegalArgumentException("Термін дії промокоду закінчився");
        }
        if (promo.getUsageLimit() != null && promo.getUsedCount() >= promo.getUsageLimit()) {
            throw new IllegalArgumentException("Ліміт використань промокоду вичерпано");
        }

        return promo;
    }

    private BigDecimal calculateDiscount(PromoCode promo, BigDecimal orderAmount) {
        if (orderAmount == null || orderAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        if (promo.getDiscountType() == DiscountType.PERCENTAGE) {
            BigDecimal discount = orderAmount
                    .multiply(promo.getDiscountValue())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            return discount.min(orderAmount);
        }
        return promo.getDiscountValue()
                .min(orderAmount)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private String normalizeCode(String rawCode) {
        return rawCode.trim().toUpperCase(Locale.ROOT);
    }

    private void requireAdmin(User user) {
        if (user == null || user.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Доступ лише для адміністратора");
        }
    }

    private PromoCodeResponse toResponse(PromoCode promo) {
        return new PromoCodeResponse(
                promo.getId(),
                promo.getCode(),
                promo.getDiscountType(),
                promo.getDiscountValue(),
                promo.getUsageLimit(),
                promo.getUsedCount(),
                promo.getExpiresAt(),
                promo.isActive(),
                promo.getCreatedAt()
        );
    }
}
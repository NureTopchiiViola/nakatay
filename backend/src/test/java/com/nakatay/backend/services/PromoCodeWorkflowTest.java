package com.nakatay.backend.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nakatay.backend.dto.request.CreateOrderRequest;
import com.nakatay.backend.dto.request.CreatePromoCodeRequest;
import com.nakatay.backend.dto.request.ValidatePromoCodeRequest;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.CustomerOrder;
import com.nakatay.backend.models.DiscountType;
import com.nakatay.backend.models.PromoCode;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.OrderRepository;
import com.nakatay.backend.repositories.PromoCodeRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PromoCodeWorkflowTest {
    private static final BigDecimal BASE_PRICE = BigDecimal.valueOf(1_000_000);
    private final User admin = User.builder().id(1L).role(Role.ADMIN).build();
    private final User customer = User.builder().id(2L).role(Role.CLIENT).build();
    private final PromoCodeRepository promos = mock(PromoCodeRepository.class);
    private final PromoCodeService service = new PromoCodeService(promos);

    @Test
    void validatesTheCreatedCodeAndRejectsItAfterDeactivation() {
        when(promos.save(any(PromoCode.class))).thenAnswer(call -> {
            PromoCode promo = call.getArgument(0);
            promo.setId(10L);
            return promo;
        });

        var created = service.createPromoCode(admin, new CreatePromoCodeRequest(
                " aqa10 ", DiscountType.PERCENTAGE, BigDecimal.TEN, 2, null));
        var stored = ArgumentCaptor.forClass(PromoCode.class);
        verify(promos).save(stored.capture());
        when(promos.findByCodeIgnoreCase("AQA10")).thenReturn(Optional.of(stored.getValue()));
        when(promos.findById(created.id())).thenReturn(Optional.of(stored.getValue()));
        var validation = new ValidatePromoCodeRequest(created.code(), BASE_PRICE);
        assertEquals("AQA10", created.code());
        assertEquals(new BigDecimal("900000.00"), service.validatePromoCode(validation).finalAmount());

        assertFalse(service.updateStatus(admin, created.id(), false).isActive());
        assertThrows(IllegalArgumentException.class, () -> service.validatePromoCode(validation));
    }

    @Test
    void rejectsExpiredAndUnknownCodesAndRestrictsTheAdminList() {
        PromoCode expired = new PromoCode();
        expired.setExpiresAt(OffsetDateTime.parse("2020-01-01T00:00:00Z"));
        when(promos.findByCodeIgnoreCase("EXPIRED")).thenReturn(Optional.of(expired));

        assertThrows(IllegalArgumentException.class,
                () -> service.validatePromoCode(new ValidatePromoCodeRequest("EXPIRED", BASE_PRICE)));
        assertThrows(IllegalArgumentException.class,
                () -> service.validatePromoCode(new ValidatePromoCodeRequest("UNKNOWN", BASE_PRICE)));
        var forbidden = assertThrows(ResponseStatusException.class, () -> service.getAllPromoCodes(customer));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
    }

    @Test
    void onlyOrderCreationConsumesTheCodeAndShowsTheUpdatedCountToAnAdmin() {
        PromoCode promo = new PromoCode();
        promo.setId(10L);
        promo.setCode("AQA10");
        promo.setDiscountValue(BigDecimal.TEN);
        promo.setUsageLimit(2);
        when(promos.findByCodeIgnoreCase("AQA10")).thenReturn(Optional.of(promo));
        when(promos.findAllByOrderByCreatedAtDescIdDesc()).thenReturn(List.of(promo));
        when(promos.incrementUsedCountIfAvailable(eq(10L), any(OffsetDateTime.class))).thenAnswer(call -> {
            promo.setUsedCount(promo.getUsedCount() + 1);
            return 1;
        });

        var orders = mock(OrderRepository.class);
        var trims = mock(CarTrimRepository.class);
        var pricing = mock(ConfigurationPricing.class);
        var mail = mock(MailService.class);
        var orderService = new OrderService(orders, trims, new ObjectMapper(), pricing, service, mail);
        var model = new CarModel();
        model.setBrand("BMW");
        model.setModelName("328i");
        var trim = new CarTrim();
        trim.setId(42L);
        trim.setCarModel(model);
        trim.setTrimName("Sport");
        trim.setAvailable(true);
        trim.setGalleryUrls(List.of());
        when(trims.findByIdWithModel(42L)).thenReturn(Optional.of(trim));
        when(pricing.quote(trim, List.of())).thenReturn(new ConfigurationPricing.Quote(BASE_PRICE, BigDecimal.ZERO, List.of()));
        when(orders.save(any(CustomerOrder.class))).thenAnswer(call -> call.getArgument(0));

        service.validatePromoCode(new ValidatePromoCodeRequest("AQA10", BASE_PRICE));
        assertEquals(0, service.getAllPromoCodes(admin).get(0).usedCount());

        var order = orderService.createOrder(customer, new CreateOrderRequest(
                42L, null, null, null, null, List.of(), BigDecimal.ONE, "cash",
                "Олена Коваль", "0671234567", "buyer@example.test", null, List.of(), "AQA10"));

        assertEquals("AQA10", order.promoCode());
        assertEquals(new BigDecimal("900000.00"), order.totalPrice());
        assertEquals(new BigDecimal("100000.00"), order.discountAmount());
        assertEquals(1, service.getAllPromoCodes(admin).get(0).usedCount());
        verify(promos).incrementUsedCountIfAvailable(eq(10L), any(OffsetDateTime.class));
        verifyNoInteractions(mail);
    }
}

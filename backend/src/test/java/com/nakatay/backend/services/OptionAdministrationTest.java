package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.request.SaveOptionRequest;
import com.nakatay.backend.dto.response.OptionDto;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Option;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.ConfigRepository;
import com.nakatay.backend.repositories.OptionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OptionAdministrationTest {
    private final OptionRepository options = mock(OptionRepository.class);
    private final CarTrimRepository trims = mock(CarTrimRepository.class);
    private final OptionServiceImpl service = new OptionServiceImpl(
            options, mock(ConfigRepository.class), trims, mock(ConfigurationPricing.class));
    private final User admin = User.builder().role(Role.ADMIN).build();
    private final User client = User.builder().role(Role.CLIENT).build();
    private final CarTrim trim = new CarTrim();

    @Test
    void createsAndReplacesOptionFields() {
        trim.setId(5L);
        when(trims.findById(5L)).thenReturn(Optional.of(trim));
        when(options.save(any(Option.class))).thenAnswer(invocation -> {
            Option saved = invocation.getArgument(0);
            saved.setId(12L);
            return saved;
        });

        OptionDto created = service.createOption(admin, request("Paint", "Blue", true));
        assertEquals(12L, created.id());
        assertEquals("Paint", created.category());
        assertTrue(created.isAvailable());

        when(options.findById(12L)).thenReturn(Optional.of(optionFrom(created)));
        OptionDto updated = service.updateOption(admin, 12L, request("Interior", "Black", false));
        assertEquals("Interior", updated.category());
        assertEquals("Black", updated.name());
        assertFalse(updated.isAvailable());
        verify(options, times(2)).save(any(Option.class));
    }

    @Test
    void restrictsMutationsToAdminsAndReturnsNotFoundForUnknownOptions() {
        ResponseStatusException forbidden = assertThrows(ResponseStatusException.class,
                () -> service.createOption(client, request("Paint", "Blue", true)));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
        verify(options, never()).save(any(Option.class));

        when(options.findById(404L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.deleteOption(admin, 404L));
    }

    private SaveOptionRequest request(String category, String name, Boolean isAvailable) {
        return new SaveOptionRequest(5L, category, null, name, BigDecimal.ZERO,
                null, isAvailable, "paint", "blue", false, null);
    }

    private Option optionFrom(OptionDto dto) {
        return Option.builder()
                .id(dto.id())
                .carTrim(trim)
                .category(dto.category())
                .subCategory(dto.subCategory())
                .name(dto.name())
                .priceModifier(dto.priceModifier())
                .assetUrl(dto.assetUrl())
                .isAvailable(dto.isAvailable())
                .optionGroup(dto.optionGroup())
                .visualCode(dto.visualCode())
                .factoryDefault(dto.factoryDefault())
                .requiredVisualCode(dto.requiredVisualCode())
                .build();
    }
}

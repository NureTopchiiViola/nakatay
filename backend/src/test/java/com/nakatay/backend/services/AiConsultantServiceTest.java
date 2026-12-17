package com.nakatay.backend.services;

import com.nakatay.backend.dto.request.AiChatRequest;
import com.nakatay.backend.dto.response.AiChatResponse;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Option;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.OptionRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AiConsultantServiceTest {
    private final CarTrimRepository trims = mock(CarTrimRepository.class);
    private final OptionRepository options = mock(OptionRepository.class);
    private final GeminiClient geminiClient = mock(GeminiClient.class);
    private final AiConsultantService service = new AiConsultantService(trims, options, geminiClient);

    @Test
    void includesAllTrimsAndAvailableOptionsForTheCurrentModel() {
        CarModel model = model(20L, "BMW", "M4");
        CarTrim currentTrim = trim(100L, model, "Competition");
        CarTrim otherTrim = trim(101L, model, "Base");
        CarTrim unrelatedTrim = trim(200L, model(30L, "Audi", "RS6"), "Avant");
        when(trims.findAll()).thenReturn(List.of(currentTrim, otherTrim, unrelatedTrim));
        when(options.findAvailableByCarTrimIds(List.of(100L, 101L)))
                .thenReturn(List.of(
                        option(1L, currentTrim, "Carbon spoiler", "extra"),
                        option(2L, otherTrim, "Nappa leather", "interior")
                ));
        when(geminiClient.generateAdvice(anyString(), anyList()))
                .thenReturn(new GeminiClient.GeminiStructuredReply("Готово", List.of()));

        service.chat(new AiChatRequest("Що можна додати?", List.of(), null, 100L));

        ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
        verify(geminiClient).generateAdvice(prompt.capture(), anyList());
        String systemPrompt = prompt.getValue();
        assertTrue(systemPrompt.contains("BMW M4"));
        assertTrue(systemPrompt.contains("trimId=100 (Competition)"));
        assertTrue(systemPrompt.contains("trimId=101 (Base)"));
        assertTrue(systemPrompt.contains("Це поточна відкрита комплектація"));
        assertTrue(systemPrompt.contains("Carbon spoiler"));
        assertTrue(systemPrompt.contains("Nappa leather"));
        String contextSection = systemPrompt.substring(systemPrompt.indexOf("КОНТЕКСТ ПОТОЧНОЇ"));
        assertFalse(contextSection.contains("Audi RS6"));
        verify(options).findAvailableByCarTrimIds(List.of(100L, 101L));
    }

    @Test
    void usesCurrentCarIdToLoadItsTrimsAndOptions() {
        CarModel model = model(20L, "BMW", "M4");
        CarTrim currentTrim = trim(100L, model, "Competition");
        CarTrim otherTrim = trim(101L, model, "Base");
        when(trims.findAll()).thenReturn(List.of(currentTrim, otherTrim));
        when(options.findAvailableByCarTrimIds(List.of(100L, 101L))).thenReturn(List.of());
        when(geminiClient.generateAdvice(anyString(), anyList()))
                .thenReturn(new GeminiClient.GeminiStructuredReply("Готово", List.of()));

        service.chat(new AiChatRequest("Порівняй комплектації", List.of(), 20L, null));

        ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
        verify(geminiClient).generateAdvice(prompt.capture(), anyList());
        assertTrue(prompt.getValue().contains("trimId=100 (Competition)"));
        assertTrue(prompt.getValue().contains("trimId=101 (Base)"));
        verify(options).findAvailableByCarTrimIds(List.of(100L, 101L));
    }

    @Test
    void doesNotQueryContextOptionsWhenNoCarContextWasProvided() {
        when(trims.findAll()).thenReturn(List.of());
        when(geminiClient.generateAdvice(anyString(), anyList()))
                .thenReturn(new GeminiClient.GeminiStructuredReply("Готово", List.of()));

        service.chat(new AiChatRequest("Порадь авто", List.of(), null, null));

        verify(options, never()).findAvailableByCarTrimIds(anyList());
    }

    @Test
    void mapsRecommendedTrimIdsToStructuredCatalogData() {
        CarModel model = model(20L, "BMW", "M4");
        model.setMainImageUrl("https://images.example/main.jpg");
        CarTrim trim = trim(100L, model, "Competition");
        trim.setYear(2025);
        trim.setPriceModifier(new BigDecimal("15000"));
        trim.setGalleryUrls(List.of("https://images.example/gallery.jpg"));
        CarTrim otherTrim = trim(101L, model, "Base");
        when(trims.findAll()).thenReturn(List.of(trim, otherTrim));
        when(geminiClient.generateAdvice(anyString(), anyList()))
                .thenReturn(new GeminiClient.GeminiStructuredReply("Рекомендація", List.of(100L, 999L, 100L, 101L)));

        AiChatResponse response = service.chat(new AiChatRequest("Порадь авто", List.of(), null, null));

        assertEquals("Рекомендація", response.reply());
        assertEquals(2, response.recommendedCars().size());
        AiChatResponse.RecommendedCarDto recommendation = response.recommendedCars().get(0);
        assertEquals(20L, recommendation.id());
        assertEquals(100L, recommendation.trimId());
        assertEquals("BMW M4 (Competition)", recommendation.title());
        assertEquals(new BigDecimal("115000"), recommendation.price());
        assertEquals("https://images.example/gallery.jpg", recommendation.imageUrl());
        assertEquals(2025, recommendation.year());
        assertEquals("COUPE", recommendation.bodyType());
        assertEquals("3.0L", recommendation.engine());
        assertEquals("AUTOMATIC", recommendation.transmission());
    }

    private CarModel model(Long id, String brand, String name) {
        CarModel model = new CarModel();
        model.setId(id);
        model.setBrand(brand);
        model.setModelName(name);
        model.setBodyType("COUPE");
        model.setBasePrice(new BigDecimal("100000"));
        model.setDescription("Модель для тесту");
        return model;
    }

    private CarTrim trim(Long id, CarModel model, String name) {
        CarTrim trim = new CarTrim();
        trim.setId(id);
        trim.setCarModel(model);
        trim.setTrimName(name);
        trim.setYear(2025);
        trim.setEngine("3.0L");
        trim.setTransmission("AUTOMATIC");
        trim.setPriceModifier(BigDecimal.ZERO);
        trim.setAvailable(true);
        return trim;
    }

    private Option option(Long id, CarTrim trim, String name, String group) {
        return Option.builder()
                .id(id)
                .carTrim(trim)
                .category("OPTIONS")
                .subCategory("Accessories")
                .name(name)
                .priceModifier(new BigDecimal("500"))
                .isAvailable(true)
                .optionGroup(group)
                .visualCode(name.toLowerCase())
                .factoryDefault(false)
                .requiredVisualCode(null)
                .build();
    }
}

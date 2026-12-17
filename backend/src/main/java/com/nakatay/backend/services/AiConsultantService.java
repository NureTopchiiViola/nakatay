package com.nakatay.backend.services;

import com.google.genai.types.Content;
import com.google.genai.types.Part;
import com.nakatay.backend.dto.request.AiChatRequest;
import com.nakatay.backend.dto.response.AiChatResponse;
import com.nakatay.backend.dto.response.AiChatResponse.RecommendedCarDto;
import com.nakatay.backend.models.CarModel;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Option;
import com.nakatay.backend.repositories.CarTrimRepository;
import com.nakatay.backend.repositories.OptionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AiConsultantService {

    private final CarTrimRepository carTrimRepository;
    private final OptionRepository optionRepository;
    private final GeminiClient geminiClient;

    private static final int MAX_MESSAGE_LENGTH = 1000;
    private static final int MAX_HISTORY_ITEM_LENGTH = 2000;
    private static final int MAX_HISTORY_TURNS = 6;
    private static final int MAX_RECOMMENDED_CARDS = 4;

    @Transactional(readOnly = true)
    public AiChatResponse chat(AiChatRequest request) {
        validateRequest(request);

        List<CarTrim> activeTrims = carTrimRepository.findAll().stream()
                .filter(t -> t.getId() != null
                        && t.isAvailable()
                        && t.getCarModel() != null
                        && !t.getCarModel().isDeleted())
                .toList();

        Map<Long, CarTrim> trimsById = activeTrims.stream()
                .collect(Collectors.toMap(CarTrim::getId, Function.identity(), (a, b) -> a));

        String systemInstruction = buildSystemPrompt(activeTrims, request.currentCarId(), request.currentTrimId());
        List<Content> contents = buildConversationContents(request);

        GeminiClient.GeminiStructuredReply aiReply = geminiClient.generateAdvice(systemInstruction, contents);

        List<RecommendedCarDto> recommendedCars = hydrateRecommendedCars(aiReply.recommendedTrimIds(), trimsById);
        return new AiChatResponse(aiReply.reply(), recommendedCars);
    }

    private void validateRequest(AiChatRequest request) {
        if (request == null || request.message() == null || request.message().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Повідомлення не може бути порожнім");
        }
        if (request.message().length() > MAX_MESSAGE_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Повідомлення не може перевищувати 1000 символів");
        }
        if (request.history() != null && request.history().size() > 12) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Надто багато повідомлень в історії");
        }
    }

    private String buildSystemPrompt(List<CarTrim> trims, Long currentCarId, Long currentTrimId) {
        StringBuilder sb = new StringBuilder();
        sb.append("""
                Ти — ввічливий та експертний AI-консультант автосалону NAKATAY.
                Відповідай виключно українською мовою, стисло (3–5 речень) та по суті.
                Рекомендуй ТІЛЬКИ автомобілі та комплектації з наведеного нижче каталогу. Ніколи не вигадуй моделі, ціни чи ID.
                Якщо запит користувача стосується підбору авто за бюджетом, кузовом або характеристиками — додай до 3-4 найкращих варіантів у поле recommendedTrimIds.
                Якщо запит загальний або користувач запитує про вже відкрите авто і не просить підібрати інші варіанти — можеш залишити recommendedTrimIds порожнім або додати лише релевантні комплектації.

                КАТАЛОГ ДОСТУПНИХ КОМПЛЕКТАЦІЙ:
                """);

        for (CarTrim trim : trims) {
            CarModel model = trim.getCarModel();
            BigDecimal totalPrice = calculateTrimPrice(trim);
            sb.append(String.format(
                    "- trimId=%d | %s %s (%s) | Кузов: %s | Рік: %s | Ціна: %s ₴ | Двигун: %s | КПП: %s%n",
                    trim.getId(),
                    safe(model.getBrand()),
                    safe(model.getModelName()),
                    safe(trim.getTrimName()),
                    safe(model.getBodyType()),
                    trim.getYear() != null ? trim.getYear() : "—",
                    totalPrice != null ? totalPrice.toPlainString() : "—",
                    safe(trim.getEngine()),
                    safe(trim.getTransmission())
            ));
        }

        if (currentCarId != null || currentTrimId != null) {
            List<CarTrim> contextTrims = findContextTrims(trims, currentCarId, currentTrimId);

            if (!contextTrims.isEmpty()) {
                CarModel contextModel = contextTrims.get(0).getCarModel();
                sb.append(String.format(
                        "%nКОНТЕКСТ ПОТОЧНОЇ ПЕРЕГЛЯНУТОЇ МОДЕЛІ (modelId=%d, %s %s, кузов: %s, базова ціна: %s ₴):%n",
                        contextModel.getId(),
                        safe(contextModel.getBrand()),
                        safe(contextModel.getModelName()),
                        safe(contextModel.getBodyType()),
                        contextModel.getBasePrice() != null ? contextModel.getBasePrice().toPlainString() : "—"
                ));
                if (contextModel.getDescription() != null && !contextModel.getDescription().isBlank()) {
                    sb.append("Опис моделі: ").append(contextModel.getDescription().trim()).append("\n");
                }

                List<Long> contextTrimIds = contextTrims.stream().map(CarTrim::getId).toList();
                Map<Long, List<Option>> availableOptionsByTrimId =
                        optionRepository.findAvailableByCarTrimIds(contextTrimIds).stream()
                                .collect(Collectors.groupingBy(
                                        option -> option.getCarTrim().getId(),
                                        LinkedHashMap::new,
                                        Collectors.toList()
                                ));

                for (CarTrim ct : contextTrims) {
                    BigDecimal ctPrice = calculateTrimPrice(ct);
                    sb.append(String.format(
                            "* trimId=%d (%s): ціна %s ₴ (модифікатор %s ₴), рік %s, двигун %s, КПП %s, visualizerKey=%s%n",
                            ct.getId(),
                            safe(ct.getTrimName()),
                            ctPrice != null ? ctPrice.toPlainString() : "—",
                            ct.getPriceModifier() != null ? ct.getPriceModifier().toPlainString() : "0",
                            ct.getYear() != null ? ct.getYear() : "—",
                            safe(ct.getEngine()),
                            safe(ct.getTransmission()),
                            safe(ct.getVisualizerKey())
                    ));
                    if (Objects.equals(ct.getId(), currentTrimId)) {
                        sb.append("  Це поточна відкрита комплектація.\n");
                    }

                    List<Option> options = availableOptionsByTrimId.getOrDefault(ct.getId(), List.of());
                    if (options.isEmpty()) {
                        sb.append("  Доступні опції: немає\n");
                    } else {
                        sb.append("  Доступні опції:\n");
                        for (Option option : options) {
                            sb.append(String.format(
                                    "    - optionId=%d | %s | підкатегорія: %s | назва: %s | група: %s | доплата: %s ₴ | visualCode: %s | за замовчуванням: %s | потрібен visualCode пакета: %s%n",
                                    option.getId(),
                                    safe(option.getCategory()),
                                    safe(option.getSubCategory()),
                                    safe(option.getName()),
                                    safe(option.getOptionGroup()),
                                    option.getPriceModifier() != null
                                            ? option.getPriceModifier().toPlainString() : "—",
                                    safe(option.getVisualCode()),
                                    option.isFactoryDefault() ? "так" : "ні",
                                    safe(option.getRequiredVisualCode())
                            ));
                        }
                    }
                }
                sb.append("Для запитань про комплектацію рекомендуй лише наведені доступні опції; не вигадуй ціну чи сумісність. Якщо користувач запитує «чим ця комплектація відрізняється від базової?» або про характеристики цього авто — порівняй комплектації саме цієї моделі.\n");
            }
        }

        return sb.toString();
    }

    private List<CarTrim> findContextTrims(List<CarTrim> trims, Long currentCarId, Long currentTrimId) {
        Long contextModelId = currentCarId;
        if (currentTrimId != null) {
            contextModelId = trims.stream()
                    .filter(trim -> Objects.equals(trim.getId(), currentTrimId))
                    .map(CarTrim::getCarModel)
                    .filter(Objects::nonNull)
                    .map(CarModel::getId)
                    .findFirst()
                    .orElse(contextModelId);
        }
        if (contextModelId == null) {
            return List.of();
        }

        Long modelId = contextModelId;
        return trims.stream()
                .filter(trim -> trim.getCarModel() != null
                        && Objects.equals(trim.getCarModel().getId(), modelId))
                .toList();
    }

    private List<Content> buildConversationContents(AiChatRequest request) {
        List<Content> contents = new ArrayList<>();

        if (request.history() != null && !request.history().isEmpty()) {
            int fromIndex = Math.max(0, request.history().size() - MAX_HISTORY_TURNS);
            for (AiChatRequest.ChatMessageItem item : request.history().subList(fromIndex, request.history().size())) {
                if (item == null || item.content() == null || item.content().isBlank()) {
                    continue;
                }
                String trimmed = item.content().length() > MAX_HISTORY_ITEM_LENGTH
                        ? item.content().substring(0, MAX_HISTORY_ITEM_LENGTH)
                        : item.content();
                String geminiRole = "assistant".equalsIgnoreCase(item.role()) || "model".equalsIgnoreCase(item.role())
                        ? "model"
                        : "user";
                contents.add(Content.builder()
                        .role(geminiRole)
                        .parts(Part.fromText(trimmed))
                        .build());
            }
        }

        contents.add(Content.builder()
                .role("user")
                .parts(Part.fromText(request.message().trim()))
                .build());

        return contents;
    }

    private List<RecommendedCarDto> hydrateRecommendedCars(List<Long> recommendedIds, Map<Long, CarTrim> trimsById) {
        if (recommendedIds == null || recommendedIds.isEmpty()) {
            return List.of();
        }

        Set<Long> uniqueValidIds = new LinkedHashSet<>();
        for (Long id : recommendedIds) {
            if (id != null && trimsById.containsKey(id)) {
                uniqueValidIds.add(id);
                if (uniqueValidIds.size() >= MAX_RECOMMENDED_CARDS) {
                    break;
                }
            }
        }

        return uniqueValidIds.stream()
                .map(trimsById::get)
                .map(this::toRecommendedCarDto)
                .toList();
    }

    private RecommendedCarDto toRecommendedCarDto(CarTrim trim) {
        CarModel model = trim.getCarModel();
        Long carModelId = model.getId() != null ? model.getId() : trim.getId();

        String brand = safe(model.getBrand());
        String modelName = safe(model.getModelName());
        String trimName = safe(trim.getTrimName());
        String title = String.join(" ", brand, modelName, trimName.isEmpty() ? "" : "(" + trimName + ")").trim();

        String imageUrl = "";
        if (trim.getGalleryUrls() != null && !trim.getGalleryUrls().isEmpty() && trim.getGalleryUrls().get(0) != null) {
            imageUrl = trim.getGalleryUrls().get(0);
        } else if (model.getMainImageUrl() != null) {
            imageUrl = model.getMainImageUrl();
        }

        return new RecommendedCarDto(
                carModelId,
                trim.getId(),
                title,
                calculateTrimPrice(trim),
                imageUrl,
                trim.getYear(),
                model.getBodyType(),
                trim.getEngine(),
                trim.getTransmission()
        );
    }

    private BigDecimal calculateTrimPrice(CarTrim trim) {
        BigDecimal base = trim.getCarModel() != null && trim.getCarModel().getBasePrice() != null
                ? trim.getCarModel().getBasePrice()
                : BigDecimal.ZERO;
        BigDecimal modifier = trim.getPriceModifier() != null
                ? trim.getPriceModifier()
                : BigDecimal.ZERO;
        return base.add(modifier);
    }

    private String safe(String value) {
        return value != null ? value.trim() : "";
    }
}
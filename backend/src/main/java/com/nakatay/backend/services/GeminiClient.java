package com.nakatay.backend.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.genai.Client;
import com.google.genai.types.Content;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.Part;
import com.google.genai.types.Schema;
import com.google.genai.types.Type;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@Component
public class GeminiClient {

    private final Client client;
    private final String model;
    private final ObjectMapper objectMapper;

    public GeminiClient(
            @Value("${ai.gemini.api-key:}") String apiKey,
            @Value("${ai.gemini.model:gemini-2.5-flash}") String model,
            ObjectMapper objectMapper
    ) {
        this.model = model;
        this.objectMapper = objectMapper;
        this.client = (apiKey != null && !apiKey.isBlank())
                ? Client.builder().apiKey(apiKey.trim()).build()
                : null;
    }

    public record GeminiStructuredReply(
            String reply,
            List<Long> recommendedTrimIds
    ) {}

    public GeminiStructuredReply generateAdvice(String systemInstruction, List<Content> contents) {
        if (client == null) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI-консультант тимчасово недоступний (не налаштовано API-ключ)"
            );
        }

        Schema responseSchema = Schema.builder()
                .type(Type.Known.OBJECT)
                .properties(Map.of(
                        "reply", Schema.builder()
                                .type(Type.Known.STRING)
                                .description("Корисна, лаконічна відповідь українською мовою (3-5 речень).")
                                .build(),
                        "recommendedTrimIds", Schema.builder()
                                .type(Type.Known.ARRAY)
                                .description("Список числових ID рекомендованих комплектацій (carTrimId) виключно з наданого каталогу. Порожній масив, якщо конкретні авто не рекомендуються.")
                                .items(Schema.builder().type(Type.Known.INTEGER).build())
                                .build()
                ))
                .required(List.of("reply", "recommendedTrimIds"))
                .build();

        GenerateContentConfig config = GenerateContentConfig.builder()
                .systemInstruction(Content.fromParts(Part.fromText(systemInstruction)))
                .responseMimeType("application/json")
                .responseSchema(responseSchema)
                .maxOutputTokens(700)
                .temperature(0.4f)
                .build();

        try {
            GenerateContentResponse response = client.models.generateContent(model, contents, config);
            String jsonText = response.text();
            if (jsonText == null || jsonText.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Порожня відповідь від AI-сервісу");
            }
            return objectMapper.readValue(jsonText, GeminiStructuredReply.class);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Не вдалося отримати відповідь від AI-консультанта. Спробуйте пізніше.",
                    e
            );
        }
    }
}
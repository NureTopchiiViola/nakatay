package com.nakatay.backend.services;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

@Component
public class CloudinaryMediaStorage implements MediaStorage {

    private static final String API_BASE_URL = "https://api.cloudinary.com/v1_1";

    private final RestClient restClient = RestClient.create();
    private final String cloudName;
    private final String apiKey;
    private final String apiSecret;
    private final String folder;

    public CloudinaryMediaStorage(
            @Value("${cloudinary.cloud-name:}") String cloudName,
            @Value("${cloudinary.api-key:}") String apiKey,
            @Value("${cloudinary.api-secret:}") String apiSecret,
            @Value("${cloudinary.folder:nakatay/cars}") String folder
    ) {
        this.cloudName = cloudName;
        this.apiKey = apiKey;
        this.apiSecret = apiSecret;
        this.folder = folder;
    }

    @Override
    public StoredMedia upload(byte[] content, String contentType) {
        requireConfiguration();
        long timestamp = Instant.now().getEpochSecond();
        Map<String, String> signedParams = Map.of(
                "folder", folder,
                "timestamp", Long.toString(timestamp)
        );

        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        HttpHeaders fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(MediaType.parseMediaType(contentType));
        form.add("file", new HttpEntity<>(new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return "car-image";
            }
        }, fileHeaders));
        form.add("folder", folder);
        form.add("timestamp", Long.toString(timestamp));
        form.add("api_key", apiKey);
        form.add("signature", sign(signedParams));

        try {
            JsonNode response = restClient.post()
                    .uri(API_BASE_URL + "/" + cloudName + "/image/upload")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);
            String url = response == null ? null : response.path("secure_url").asText(null);
            String publicId = response == null ? null : response.path("public_id").asText(null);
            if (url == null || url.isBlank() || publicId == null || publicId.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Cloudinary повернув некоректну відповідь");
            }
            return new StoredMedia(url, publicId);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не вдалося завантажити файл до Cloudinary", e);
        }
    }

    @Override
    public void delete(String publicId) {
        requireConfiguration();
        long timestamp = Instant.now().getEpochSecond();
        Map<String, String> signedParams = Map.of(
                "public_id", publicId,
                "timestamp", Long.toString(timestamp)
        );

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("public_id", publicId);
        form.add("timestamp", Long.toString(timestamp));
        form.add("api_key", apiKey);
        form.add("signature", sign(signedParams));

        try {
            JsonNode response = restClient.post()
                    .uri(API_BASE_URL + "/" + cloudName + "/image/destroy")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);
            String result = response == null ? null : response.path("result").asText(null);
            if (!"ok".equals(result) && !"not found".equals(result)) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Cloudinary не видалив файл");
            }
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не вдалося видалити файл з Cloudinary", e);
        }
    }

    private void requireConfiguration() {
        if (cloudName.isBlank() || apiKey.isBlank() || apiSecret.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Cloudinary не налаштовано: потрібні CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY та CLOUDINARY_API_SECRET"
            );
        }
    }

    private String sign(Map<String, String> params) {
        String canonical = new TreeMap<>(params).entrySet().stream()
                .map(entry -> entry.getKey() + "=" + entry.getValue())
                .reduce((first, second) -> first + "&" + second)
                .orElse("");
        try {
            byte[] digest = MessageDigest.getInstance("SHA-1")
                    .digest((canonical + apiSecret).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte value : digest) {
                hex.append(String.format(Locale.ROOT, "%02x", value & 0xFF));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-1 is not available", e);
        }
    }
}

package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.dto.response.CarMediaResponse;
import com.nakatay.backend.models.CarMedia;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarMediaRepository;
import com.nakatay.backend.repositories.CarTrimRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class CarMediaAdminService {

    private static final long MAX_FILE_SIZE = 10 * 1024 * 1024;
    private static final List<String> SUPPORTED_TYPES = List.of("image/jpeg", "image/png", "image/webp");

    private final CarMediaRepository carMediaRepository;
    private final CarTrimRepository carTrimRepository;
    private final MediaStorage mediaStorage;

    @Transactional(readOnly = true)
    public List<CarMediaResponse> getMedia(User currentUser, Long trimId) {
        requireAdmin(currentUser);
        requireTrim(trimId);
        return carMediaRepository.findOrderedByTrimId(trimId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CarMediaResponse upload(User currentUser, Long trimId, MultipartFile file) {
        requireAdmin(currentUser);
        CarTrim trim = carTrimRepository.findByIdForUpdate(trimId)
                .orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));
        String contentType = validateFile(file);

        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не вдалося прочитати файл", e);
        }

        List<CarMedia> existingMedia =
                carMediaRepository.findOrderedByTrimId(trimId);
        MediaStorage.StoredMedia stored = mediaStorage.upload(content, contentType);

        CarMedia media = new CarMedia();
        media.setCarTrim(trim);
        media.setImageUrl(stored.url());
        media.setCloudinaryPublicId(stored.publicId());
        media.setMain(existingMedia.isEmpty());
        media.setSortOrder(existingMedia.stream()
                .mapToInt(CarMedia::getSortOrder)
                .max()
                .orElse(-1) + 1);
        return toResponse(carMediaRepository.save(media));
    }

    @Transactional
    public void delete(User currentUser, Long trimId, Long mediaId) {
        requireAdmin(currentUser);
        carTrimRepository.findByIdForUpdate(trimId)
                .orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));
        CarMedia media = findMedia(trimId, mediaId);

        if (media.getCloudinaryPublicId() != null) {
            mediaStorage.delete(media.getCloudinaryPublicId());
        }
        boolean wasMain = media.isMain();
        carMediaRepository.delete(media);
        if (wasMain) {
            carMediaRepository.flush();
            carMediaRepository.findOrderedByTrimId(trimId).stream()
                    .findFirst()
                    .ifPresent(nextMain -> {
                        nextMain.setMain(true);
                        carMediaRepository.save(nextMain);
                    });
        }
    }

    @Transactional
    public CarMediaResponse setMain(User currentUser, Long trimId, Long mediaId) {
        requireAdmin(currentUser);
        carTrimRepository.findByIdForUpdate(trimId)
                .orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));
        CarMedia selectedMedia = findMedia(trimId, mediaId);

        List<CarMedia> media = carMediaRepository.findOrderedByTrimId(trimId);
        media.forEach(item -> item.setMain(item.getId().equals(selectedMedia.getId())));
        carMediaRepository.saveAll(media);
        return toResponse(selectedMedia);
    }

    private String validateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Файл не може бути порожнім");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Максимальний розмір файлу — 10 МБ");
        }
        String contentType = file.getContentType();
        if (contentType != null) {
            contentType = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        }
        if (contentType == null || !SUPPORTED_TYPES.contains(contentType)) {
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Підтримуються JPEG, PNG та WebP");
        }

        try {
            byte[] header;
            try (var input = file.getInputStream()) {
                header = input.readNBytes(12);
            }
            if (!matchesImageSignature(contentType, header)) {
                throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Вміст файлу не відповідає типу зображення");
            }
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Не вдалося прочитати файл", e);
        }
        return contentType;
    }

    private boolean matchesImageSignature(String contentType, byte[] header) {
        return switch (contentType) {
            case "image/jpeg" -> header.length >= 3
                    && (header[0] & 0xFF) == 0xFF && (header[1] & 0xFF) == 0xD8 && (header[2] & 0xFF) == 0xFF;
            case "image/png" -> header.length >= 8
                    && (header[0] & 0xFF) == 0x89 && header[1] == 0x50 && header[2] == 0x4E
                    && header[3] == 0x47 && header[4] == 0x0D && header[5] == 0x0A
                    && header[6] == 0x1A && header[7] == 0x0A;
            case "image/webp" -> header.length >= 12
                    && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46
                    && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50;
            default -> false;
        };
    }

    private CarTrim requireTrim(Long trimId) {
        return carTrimRepository.findById(trimId)
                .orElseThrow(() -> new ResourceNotFoundException("Комплектацію не знайдено"));
    }

    private CarMedia findMedia(Long trimId, Long mediaId) {
        return carMediaRepository.findByIdAndCarTrim_Id(mediaId, trimId)
                .orElseThrow(() -> new ResourceNotFoundException("Медіафайл не знайдено"));
    }

    private void requireAdmin(User user) {
        if (user == null || user.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Доступ лише для адміністратора");
        }
    }

    private CarMediaResponse toResponse(CarMedia media) {
        return new CarMediaResponse(media.getId(), media.getImageUrl(), media.isMain());
    }
}

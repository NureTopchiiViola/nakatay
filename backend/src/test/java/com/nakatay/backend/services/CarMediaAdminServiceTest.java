package com.nakatay.backend.services;

import com.nakatay.backend.common.exception.ResourceNotFoundException;
import com.nakatay.backend.models.CarMedia;
import com.nakatay.backend.models.CarTrim;
import com.nakatay.backend.models.Role;
import com.nakatay.backend.models.User;
import com.nakatay.backend.repositories.CarMediaRepository;
import com.nakatay.backend.repositories.CarTrimRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CarMediaAdminServiceTest {
    private final CarMediaRepository mediaRepository = mock(CarMediaRepository.class);
    private final CarTrimRepository trimRepository = mock(CarTrimRepository.class);
    private final MediaStorage mediaStorage = mock(MediaStorage.class);
    private final CarMediaAdminService service =
            new CarMediaAdminService(mediaRepository, trimRepository, mediaStorage);
    private final User admin = User.builder().role(Role.ADMIN).build();
    private final User client = User.builder().role(Role.CLIENT).build();

    @Test
    void uploadsAnImageAndMakesTheFirstImagePrimary() {
        CarTrim trim = new CarTrim();
        trim.setId(5L);
        when(trimRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(trim));
        when(mediaRepository.findOrderedByTrimId(5L)).thenReturn(List.of());
        when(mediaStorage.upload(any(byte[].class), any(String.class)))
                .thenReturn(new MediaStorage.StoredMedia("https://cdn.example/car.png", "cars/car-1"));
        when(mediaRepository.save(any(CarMedia.class))).thenAnswer(invocation -> {
            CarMedia media = invocation.getArgument(0);
            media.setId(12L);
            return media;
        });

        var result = service.upload(admin, 5L, pngFile());

        assertEquals(12L, result.id());
        assertEquals("https://cdn.example/car.png", result.url());
        assertTrue(result.isMain());
        verify(mediaStorage).upload(any(byte[].class), org.mockito.ArgumentMatchers.eq("image/png"));
    }

    @Test
    void rejectsNonAdminsAndFilesWithInvalidImageSignatures() {
        ResponseStatusException forbidden = assertThrows(ResponseStatusException.class,
                () -> service.upload(client, 5L, pngFile()));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());

        when(trimRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(new CarTrim()));
        MockMultipartFile invalidFile = new MockMultipartFile(
                "file", "not-an-image.png", "image/png", "not an image".getBytes());
        ResponseStatusException invalid = assertThrows(ResponseStatusException.class,
                () -> service.upload(admin, 5L, invalidFile));
        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, invalid.getStatusCode());
        verify(mediaStorage, never()).upload(any(byte[].class), any(String.class));
    }

    @Test
    void deletingThePrimaryPromotesTheNextImageAndUnknownMediaIsNotFound() {
        CarMedia primary = media(12L, true, "cars/primary");
        CarMedia next = media(13L, false, "cars/next");
        when(trimRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(new CarTrim()));
        when(mediaRepository.findByIdAndCarTrim_Id(12L, 5L)).thenReturn(Optional.of(primary));
        when(mediaRepository.findOrderedByTrimId(5L))
                .thenReturn(List.of(next));

        service.delete(admin, 5L, 12L);

        assertTrue(next.isMain());
        verify(mediaStorage).delete("cars/primary");
        verify(mediaRepository).delete(primary);
        verify(mediaRepository).save(next);

        when(mediaRepository.findByIdAndCarTrim_Id(404L, 5L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> service.setMain(admin, 5L, 404L));
    }

    @Test
    void settingAnotherImageAsPrimaryClearsThePreviousOne() {
        CarMedia first = media(12L, true, "cars/first");
        CarMedia second = media(13L, false, "cars/second");
        when(trimRepository.findByIdForUpdate(5L)).thenReturn(Optional.of(new CarTrim()));
        when(mediaRepository.findByIdAndCarTrim_Id(13L, 5L)).thenReturn(Optional.of(second));
        when(mediaRepository.findOrderedByTrimId(5L))
                .thenReturn(List.of(first, second));

        var result = service.setMain(admin, 5L, 13L);

        assertFalse(first.isMain());
        assertTrue(second.isMain());
        assertTrue(result.isMain());
        verify(mediaRepository).saveAll(List.of(first, second));
    }

    private MockMultipartFile pngFile() {
        return new MockMultipartFile(
                "file",
                "car.png",
                "image/png",
                new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00}
        );
    }

    private CarMedia media(Long id, boolean isMain, String publicId) {
        CarMedia media = new CarMedia();
        media.setId(id);
        media.setMain(isMain);
        media.setCloudinaryPublicId(publicId);
        media.setSortOrder(id.intValue());
        return media;
    }
}

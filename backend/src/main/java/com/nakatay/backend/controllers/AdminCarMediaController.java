package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.response.CarMediaResponse;
import com.nakatay.backend.models.User;
import com.nakatay.backend.services.CarMediaAdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/admin/cars/{id}/media")
@RequiredArgsConstructor
public class AdminCarMediaController {

    private final CarMediaAdminService carMediaAdminService;

    @GetMapping
    public List<CarMediaResponse> getMedia(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser
    ) {
        return carMediaAdminService.getMedia(currentUser, id);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CarMediaResponse> upload(
            @PathVariable Long id,
            @RequestPart("file") MultipartFile file,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(carMediaAdminService.upload(currentUser, id, file));
    }

    @DeleteMapping("/{mediaId}")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @PathVariable Long mediaId,
            @AuthenticationPrincipal User currentUser
    ) {
        carMediaAdminService.delete(currentUser, id, mediaId);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{mediaId}/main")
    public CarMediaResponse setMain(
            @PathVariable Long id,
            @PathVariable Long mediaId,
            @AuthenticationPrincipal User currentUser
    ) {
        return carMediaAdminService.setMain(currentUser, id, mediaId);
    }
}

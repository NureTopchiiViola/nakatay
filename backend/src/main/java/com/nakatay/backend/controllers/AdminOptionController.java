package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.request.SaveOptionRequest;
import com.nakatay.backend.dto.response.OptionDto;
import com.nakatay.backend.models.User;
import com.nakatay.backend.services.OptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/options")
@RequiredArgsConstructor
public class AdminOptionController {

    private final OptionService optionService;

    @PostMapping
    public ResponseEntity<OptionDto> create(
            @RequestBody SaveOptionRequest request,
            @AuthenticationPrincipal User currentUser
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(optionService.createOption(currentUser, request));
    }

    @PutMapping("/{id}")
    public OptionDto update(
            @PathVariable Long id,
            @RequestBody SaveOptionRequest request,
            @AuthenticationPrincipal User currentUser
    ) {
        return optionService.updateOption(currentUser, id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @AuthenticationPrincipal User currentUser
    ) {
        optionService.deleteOption(currentUser, id);
        return ResponseEntity.noContent().build();
    }
}

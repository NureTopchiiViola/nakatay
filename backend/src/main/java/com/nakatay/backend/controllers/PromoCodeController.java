package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.request.CreatePromoCodeRequest;
import com.nakatay.backend.dto.request.ValidatePromoCodeRequest;
import com.nakatay.backend.dto.response.PromoCodeResponse;
import com.nakatay.backend.dto.response.ValidatePromoCodeResponse;
import com.nakatay.backend.models.User;
import com.nakatay.backend.services.PromoCodeService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/promo-codes")
@RequiredArgsConstructor
public class PromoCodeController {

    private final PromoCodeService promoCodeService;

    @PostMapping("/validate")
    public ValidatePromoCodeResponse validate(@RequestBody ValidatePromoCodeRequest request) {
        return promoCodeService.validatePromoCode(request);
    }

    @GetMapping
    public List<PromoCodeResponse> getAll(@AuthenticationPrincipal User currentUser) {
        return promoCodeService.getAllPromoCodes(currentUser);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PromoCodeResponse create(
            @RequestBody CreatePromoCodeRequest request,
            @AuthenticationPrincipal User currentUser
    ) {
        return promoCodeService.createPromoCode(currentUser, request);
    }

    @PatchMapping("/{id}/status")
    public PromoCodeResponse updateStatus(
            @PathVariable Long id,
            @RequestParam boolean isActive,
            @AuthenticationPrincipal User currentUser
    ) {
        return promoCodeService.updateStatus(currentUser, id, isActive);
    }
}
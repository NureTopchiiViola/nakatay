package com.nakatay.backend.controllers;

import com.nakatay.backend.dto.request.AiChatRequest;
import com.nakatay.backend.dto.response.AiChatResponse;
import com.nakatay.backend.services.AiConsultantService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiChatController {

    private final AiConsultantService aiConsultantService;

    @PostMapping("/chat")
    public ResponseEntity<AiChatResponse> chat(@RequestBody AiChatRequest request) {
        AiChatResponse response = aiConsultantService.chat(request);
        return ResponseEntity.ok(response);
    }
}
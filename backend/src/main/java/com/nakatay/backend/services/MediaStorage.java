package com.nakatay.backend.services;

public interface MediaStorage {
    StoredMedia upload(byte[] content, String contentType);

    void delete(String publicId);

    record StoredMedia(String url, String publicId) {}
}

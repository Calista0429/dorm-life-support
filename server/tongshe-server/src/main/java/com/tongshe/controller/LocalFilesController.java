package com.tongshe.controller;

import com.tongshe.storage.LocalDiskObjectStorage;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Path;
import java.util.Optional;

/** Serves files of the dev-only local store. Outside {@code /api}: the signed link is the credential. */
@RestController
@Profile("local-storage")
public class LocalFilesController {

    private static final String PREFIX = "/local-files/";

    private final LocalDiskObjectStorage storage;

    public LocalFilesController(LocalDiskObjectStorage storage) {
        this.storage = storage;
    }

    @GetMapping("/local-files/**")
    public ResponseEntity<FileSystemResource> get(HttpServletRequest request,
                                                  @RequestParam long exp, @RequestParam String sig) {
        String uri = request.getRequestURI().substring(request.getContextPath().length());
        String key = uri.startsWith(PREFIX) ? uri.substring(PREFIX.length()) : "";
        Optional<Path> file = storage.openVerified(key, exp, sig);
        if (file.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(LocalDiskObjectStorage.contentTypeFor(key)))
                .body(new FileSystemResource(file.get()));
    }
}

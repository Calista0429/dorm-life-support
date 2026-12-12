package com.tongshe.storage;

import com.tongshe.config.TongsheProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Dev-only store (profile {@code local-storage}) that keeps files on disk and hands out HMAC-signed, expiring
 * links served by {@code LocalFilesController}. Never used with real S3.
 */
@Component
@Profile("local-storage")
public class LocalDiskObjectStorage implements ObjectStorage {

    static final String URL_PREFIX = "/local-files/";

    private final Path root;
    private final byte[] secret;
    private final Clock clock;

    @Autowired
    public LocalDiskObjectStorage(TongsheProperties properties, Clock clock) {
        this(Path.of(properties.getStorage().getLocalDir()), properties.getJwt().getSecret(), clock);
    }

    LocalDiskObjectStorage(Path root, String secret, Clock clock) {
        this.root = root.toAbsolutePath().normalize();
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.clock = clock;
    }

    @Override
    public void put(String key, byte[] bytes, String contentType) {
        Path target = resolve(key)
                .orElseThrow(() -> new IllegalArgumentException("Key escapes the storage root: " + key));
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public URI presignGet(String key, Duration ttl, String downloadFileName) {
        long exp = clock.instant().plus(ttl).getEpochSecond();
        return URI.create(URL_PREFIX + key + "?exp=" + exp + "&sig=" + sign(key, exp));
    }

    /** The file for a signed link, or empty when the signature is wrong, the link expired, or the key is unsafe. */
    public Optional<Path> openVerified(String key, long exp, String sig) {
        if (sig == null || clock.instant().getEpochSecond() > exp) {
            return Optional.empty();
        }
        boolean valid = MessageDigest.isEqual(sign(key, exp).getBytes(StandardCharsets.UTF_8),
                sig.getBytes(StandardCharsets.UTF_8));
        if (!valid) {
            return Optional.empty();
        }
        return resolve(key).filter(Files::isRegularFile);
    }

    public static String contentTypeFor(String key) {
        String lower = key.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".png")) {
            return "image/png";
        }
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            return "image/jpeg";
        }
        if (lower.endsWith(".pdf")) {
            return "application/pdf";
        }
        return "application/octet-stream";
    }

    private Optional<Path> resolve(String key) {
        if (key == null || key.isEmpty() || key.startsWith("/") || key.indexOf('\0') >= 0) {
            return Optional.empty();
        }
        Path path = root.resolve(key).normalize();
        return path.startsWith(root) && !path.equals(root) ? Optional.of(path) : Optional.empty();
    }

    private String sign(String key, long exp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal((key + "\n" + exp).getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}

package com.tongshe.storage;

import com.tongshe.support.MutableClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LocalDiskObjectStorageTest {

    static final String KEY = "rooms/1/2026/abc.png";

    @TempDir
    Path root;

    MutableClock clock = new MutableClock(Instant.parse("2026-12-10T01:00:00Z"));
    LocalDiskObjectStorage storage;

    @BeforeEach
    void setUp() {
        storage = new LocalDiskObjectStorage(root, "a-secret-of-at-least-thirty-two-bytes!!", clock);
        storage.put(KEY, new byte[]{1, 2, 3}, "image/png");
    }

    private Map<String, String> params(URI url) {
        return Stream.of(url.getRawQuery().split("&")).map(p -> p.split("=", 2))
                .collect(Collectors.toMap(p -> p[0], p -> p[1]));
    }

    private Optional<Path> open(String key, URI url) {
        Map<String, String> q = params(url);
        return storage.openVerified(key, Long.parseLong(q.get("exp")), q.get("sig"));
    }

    @Test
    void signAndVerify_roundTrip_returnsStoredFile() throws Exception {
        URI url = storage.presignGet(KEY, Duration.ofMinutes(10), "x.png");

        assertThat(url.getPath()).isEqualTo("/local-files/" + KEY);
        assertThat(params(url).get("exp")).isEqualTo(String.valueOf(clock.instant().plusSeconds(600).getEpochSecond()));
        Optional<Path> file = open(KEY, url);
        assertThat(file).isPresent();
        assertThat(Files.readAllBytes(file.get())).containsExactly(1, 2, 3);
    }

    @Test
    void verify_expired_rejected() {
        URI url = storage.presignGet(KEY, Duration.ofMinutes(10), "x.png");
        clock.setInstant(clock.instant().plus(Duration.ofMinutes(10)).plusSeconds(1));

        assertThat(open(KEY, url)).isEmpty();
    }

    @Test
    void verify_tamperedSignature_rejected() {
        URI url = storage.presignGet(KEY, Duration.ofMinutes(10), "x.png");
        Map<String, String> q = params(url);
        String sig = q.get("sig");
        String tampered = (sig.charAt(0) == 'a' ? "b" : "a") + sig.substring(1);

        assertThat(storage.openVerified(KEY, Long.parseLong(q.get("exp")), tampered)).isEmpty();
        assertThat(storage.openVerified(KEY, Long.parseLong(q.get("exp")) + 1, sig)).isEmpty();
        assertThat(storage.openVerified("rooms/1/2026/other.png", Long.parseLong(q.get("exp")), sig)).isEmpty();
    }

    @Test
    void traversalKey_rejected_evenWithValidSignature() throws Exception {
        Files.writeString(root.getParent().resolve("secret.txt"), "top secret");
        String key = "../secret.txt";
        URI url = storage.presignGet(key, Duration.ofMinutes(10), "x");

        assertThat(open(key, url)).isEmpty();
        URI abs = storage.presignGet("/etc/passwd", Duration.ofMinutes(10), "x");
        assertThat(open("/etc/passwd", abs)).isEmpty();
        assertThatThrownBy(() -> storage.put("../escape.png", new byte[]{1}, "image/png"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void contentTypeFor_usesExtension() {
        assertThat(LocalDiskObjectStorage.contentTypeFor("a.png")).isEqualTo("image/png");
        assertThat(LocalDiskObjectStorage.contentTypeFor("a.jpg")).isEqualTo("image/jpeg");
        assertThat(LocalDiskObjectStorage.contentTypeFor("a.pdf")).isEqualTo("application/pdf");
        assertThat(LocalDiskObjectStorage.contentTypeFor("a.bin")).isEqualTo("application/octet-stream");
    }
}

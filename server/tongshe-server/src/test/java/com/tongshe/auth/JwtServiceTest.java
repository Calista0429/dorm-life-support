package com.tongshe.auth;

import com.tongshe.config.TongsheProperties;
import com.tongshe.service.impl.JwtService;
import com.tongshe.support.MutableClock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "tongshe-test-secret-0123456789abcdef0123456789";
    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-10T01:00:00Z"));

    private JwtService service(String secret) {
        TongsheProperties props = new TongsheProperties();
        props.getJwt().setSecret(secret);
        props.getJwt().setTtl(Duration.ofDays(7));
        return new JwtService(props, clock);
    }

    @Test
    void issueThenParse_roundTrips() {
        JwtService jwt = service(SECRET);
        assertThat(jwt.parse(jwt.issue(42L, 3))).contains(new JwtService.TokenClaims(42L, 3));
    }

    @Test
    void tamperedToken_parsesEmpty() {
        JwtService jwt = service(SECRET);
        String token = jwt.issue(42L, 0);
        String tampered = token.substring(0, token.length() - 2) + (token.endsWith("AA") ? "BB" : "AA");
        assertThat(jwt.parse(tampered)).isEmpty();
        assertThat(jwt.parse("garbage")).isEmpty();
        assertThat(jwt.parse("")).isEmpty();
        assertThat(jwt.parse(null)).isEmpty();
    }

    @Test
    void tokenSignedWithOtherSecret_parsesEmpty() {
        String token = service("another-secret-0123456789abcdef0123456789").issue(42L, 0);
        assertThat(service(SECRET).parse(token)).isEmpty();
    }

    @Test
    void parse_usesInjectedClockForExpiry() {
        JwtService jwt = service(SECRET);
        String token = jwt.issue(42L, 0);
        clock.setInstant(clock.instant().plus(Duration.ofDays(7)).minusSeconds(5));
        assertThat(jwt.parse(token)).contains(new JwtService.TokenClaims(42L, 0));
        clock.setInstant(clock.instant().plusSeconds(10));
        assertThat(jwt.parse(token)).isEmpty();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   ", "${TONGSHE_JWT_SECRET}", "too-short-secret", "0123456789012345678901234567890"})
    void invalidSecret_failsStartup(String secret) {
        assertThatThrownBy(() -> service(secret))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("tongshe.jwt.secret must be at least 32 bytes");
    }

    @Test
    void exactly32ByteSecret_isAccepted() {
        assertThat(service("01234567890123456789012345678901").issue(1L, 0)).isNotBlank();
    }
}

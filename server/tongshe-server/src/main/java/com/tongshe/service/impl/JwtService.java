package com.tongshe.service.impl;

import com.tongshe.config.TongsheProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.Date;
import java.util.Optional;

/** Issues and parses HS256 tokens. Time comes from the injected {@link Clock}, both for issuing and for expiry. */
@Service
public class JwtService {

    private static final String UID = "uid";

    private final SecretKey key;
    private final Duration ttl;
    private final Clock clock;

    public JwtService(TongsheProperties properties, Clock clock) {
        String secret = properties.getJwt().getSecret();
        if (secret == null || secret.isBlank() || secret.startsWith("${")
                || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("tongshe.jwt.secret must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.ttl = properties.getJwt().getTtl();
        this.clock = clock;
    }

    public String issue(long userId) {
        Date now = Date.from(clock.instant());
        return Jwts.builder()
                .claim(UID, userId)
                .issuedAt(now)
                .expiration(Date.from(clock.instant().plus(ttl)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    /** The user id in a valid, unexpired token; empty for anything else. */
    public Optional<Long> parse(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .clock(() -> Date.from(clock.instant()))
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            Number uid = claims.get(UID, Number.class);
            return uid == null ? Optional.empty() : Optional.of(uid.longValue());
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}

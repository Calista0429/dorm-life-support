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
    private static final String TV = "tv";

    /** {@code tokenVersion} is 0 for tokens issued before V3, which carry no {@code tv} claim. */
    public record TokenClaims(long userId, int tokenVersion) {
    }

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

    public String issue(long userId, int tokenVersion) {
        Date now = Date.from(clock.instant());
        return Jwts.builder()
                .claim(UID, userId)
                .claim(TV, tokenVersion)
                .issuedAt(now)
                .expiration(Date.from(clock.instant().plus(ttl)))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    /** The claims of a valid, unexpired token; empty for anything else. */
    public Optional<TokenClaims> parse(String token) {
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
            if (uid == null) {
                return Optional.empty();
            }
            Number tv = claims.get(TV, Number.class);
            return Optional.of(new TokenClaims(uid.longValue(), tv == null ? 0 : tv.intValue()));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}

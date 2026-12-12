package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.IdempotencyMapper;
import com.tongshe.pojo.entity.IdempotencyRecord;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.MapperFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.SerializationFeature;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.function.Supplier;

/** Makes write endpoints safe to retry: the first response for (user, key) is stored and replayed. */
@Service
public class IdempotencyService {

    private final IdempotencyMapper mapper;
    private final TransactionTemplate tx;
    private final ObjectMapper json;
    private final ObjectMapper canonicalJson;
    private final Clock clock;

    public IdempotencyService(IdempotencyMapper mapper, TransactionTemplate tx, ObjectMapper json, Clock clock) {
        this.mapper = mapper;
        this.tx = tx;
        this.json = json;
        this.canonicalJson = json.rebuild()
                .enable(MapperFeature.SORT_PROPERTIES_ALPHABETICALLY)
                .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
                .build();
        this.clock = clock;
    }

    /**
     * Runs {@code action} at most once per (userId, key) and replays its stored response afterwards.
     * Owns the transaction: call it outside any transaction; {@code @Transactional} service methods inside
     * {@code action} join it, so the side effects and the record commit or roll back together.
     *
     * @throws AppException IDEMPOTENCY_KEY_REUSED when the key was used with a different request
     */
    public <T> T run(long userId, String key, Object request, Class<T> type, Supplier<T> action) {
        String hash = hash(request);
        try {
            return tx.execute(status -> {
                IdempotencyRecord existing = mapper.find(userId, key);
                if (existing != null) {
                    return replay(existing, hash, type);
                }
                T result = action.get();
                mapper.insert(IdempotencyRecord.builder()
                        .userId(userId)
                        .idemKey(key)
                        .requestHash(hash)
                        .responseJson(json.writeValueAsString(result))
                        .createdAt(clock.instant())
                        .build());
                return result;
            });
        } catch (DuplicateKeyException lostRace) {
            // A concurrent call with the same key committed first; our transaction rolled back. Replay its response.
            return tx.execute(status -> {
                IdempotencyRecord winner = mapper.find(userId, key);
                if (winner == null) {
                    throw lostRace;
                }
                return replay(winner, hash, type);
            });
        }
    }

    private <T> T replay(IdempotencyRecord record, String hash, Class<T> type) {
        if (!record.getRequestHash().equals(hash)) {
            throw new AppException(ErrorCode.IDEMPOTENCY_KEY_REUSED);
        }
        return json.readValue(record.getResponseJson(), type);
    }

    private String hash(Object request) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(canonicalJson.writeValueAsString(request).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

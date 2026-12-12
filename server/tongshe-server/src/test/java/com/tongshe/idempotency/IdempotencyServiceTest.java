package com.tongshe.idempotency;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.service.impl.IdempotencyService;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class IdempotencyServiceTest extends IntegrationTest {

    record Req(String op, long roomId, String note) {
    }

    record Res(long n, BigDecimal amount, Instant at) {
    }

    @Autowired
    IdempotencyService idempotency;

    private static String key() {
        return UUID.randomUUID().toString();
    }

    private Res res(int n) {
        return new Res(n, new BigDecimal("12.50"), Instant.parse("2026-12-10T01:00:00Z"));
    }

    @Test
    void sameKeySameBody_actionRunsOnce_returnsSameResult() {
        AtomicInteger calls = new AtomicInteger();
        String k = key();
        Req req = new Req("expense.create", 1, "rent");

        Res first = idempotency.run(7, k, req, Res.class, () -> res(calls.incrementAndGet()));
        Res second = idempotency.run(7, k, new Req("expense.create", 1, "rent"), Res.class,
                () -> res(calls.incrementAndGet()));

        assertThat(calls).hasValue(1);
        assertThat(second).isEqualTo(first);
        assertThat(jdbc.queryForObject("SELECT response_json FROM idempotency_record", String.class))
                .contains("\"12.50\"").contains("2026-12-10T01:00:00Z");
        assertThat(jdbc.queryForObject("SELECT request_hash FROM idempotency_record", String.class))
                .matches("[0-9a-f]{64}");
    }

    @Test
    void sameKeyDifferentBody_reused422() {
        String k = key();
        idempotency.run(7, k, new Req("expense.create", 1, "rent"), Res.class, () -> res(1));

        assertThatThrownBy(() -> idempotency.run(7, k, new Req("expense.create", 1, "water"), Res.class, () -> res(2)))
                .isInstanceOfSatisfying(AppException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.IDEMPOTENCY_KEY_REUSED));
    }

    @Test
    void differentUsersSameKey_independent() {
        AtomicInteger calls = new AtomicInteger();
        String k = key();
        Req req = new Req("expense.create", 1, "rent");

        Res a = idempotency.run(7, k, req, Res.class, () -> res(calls.incrementAndGet()));
        Res b = idempotency.run(8, k, req, Res.class, () -> res(calls.incrementAndGet()));

        assertThat(calls).hasValue(2);
        assertThat(a).isNotEqualTo(b);
    }

    @Test
    void actionThrows_noRecordStored_retryRunsAgain() {
        AtomicInteger calls = new AtomicInteger();
        String k = key();
        Req req = new Req("expense.create", 1, "rent");

        assertThatThrownBy(() -> idempotency.run(7, k, req, Res.class, () -> {
            calls.incrementAndGet();
            throw new IllegalStateException("boom");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM idempotency_record", Integer.class)).isZero();

        Res res = idempotency.run(7, k, req, Res.class, () -> res(calls.incrementAndGet()));

        assertThat(calls).hasValue(2);
        assertThat(res.n()).isEqualTo(2);
    }

    @Test
    void concurrentSameKey_onlyOneSideEffectCommitted() throws Exception {
        String k = key();
        Req req = new Req("expense.create", 1, "rent");
        CountDownLatch bothInside = new CountDownLatch(2);
        AtomicInteger seq = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<Res> call = () -> idempotency.run(7, k, req, Res.class, () -> {
                bothInside.countDown();
                try {
                    if (!bothInside.await(10, TimeUnit.SECONDS)) {
                        throw new IllegalStateException("other thread never entered its transaction");
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(e);
                }
                jdbc.update("INSERT INTO room (apartment, building, room_no, timezone, created_at) VALUES ('A','B','1','Asia/Shanghai', NOW(3))");
                return res(seq.incrementAndGet());
            });
            Future<Res> f1 = pool.submit(call);
            Future<Res> f2 = pool.submit(call);
            Res r1 = f1.get(30, TimeUnit.SECONDS);
            Res r2 = f2.get(30, TimeUnit.SECONDS);

            assertThat(r1).isEqualTo(r2);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room", Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM idempotency_record", Integer.class)).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }
}

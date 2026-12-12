package com.tongshe.common.split;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

class ShareCalculatorTest {

    static Stream<JsonNode> sharedCases() throws Exception {
        JsonNode root = new ObjectMapper().readTree(Files.readString(Path.of("../../shared/split-cases.json")));
        List<JsonNode> cases = new ArrayList<>();
        root.forEach(cases::add);
        return cases.stream();
    }

    @ParameterizedTest
    @MethodSource("sharedCases")
    void equal_matchesSharedCases(JsonNode c) {
        BigDecimal total = new BigDecimal(c.get("total").asString());
        List<Long> ids = new ArrayList<>();
        c.get("userIds").forEach(n -> ids.add(n.asLong()));

        if (c.has("error")) {
            assertThatThrownBy(() -> ShareCalculator.equal(total, ids))
                    .isInstanceOfSatisfying(AppException.class,
                            e -> assertThat(e.code().name()).isEqualTo(c.get("error").asString()));
            return;
        }
        Map<Long, String> actual = new LinkedHashMap<>();
        ShareCalculator.equal(total, ids).forEach((k, v) -> actual.put(k, v.toPlainString()));
        Map<Long, String> expected = new LinkedHashMap<>();
        c.get("expected").properties().forEach(e -> expected.put(Long.parseLong(e.getKey()), e.getValue().asString()));
        assertThat(actual).containsExactlyEntriesOf(expected);
    }

    @Test
    void equal_emptyOrDuplicateIds_rejected() {
        BigDecimal total = new BigDecimal("10.00");
        assertThatThrownBy(() -> ShareCalculator.equal(total, List.of()))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION));
        assertThatThrownBy(() -> ShareCalculator.equal(total, List.of(1L, 2L, 1L)))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION));
    }

    @Test
    void custom_valid_orderedByUserId() {
        Map<Long, BigDecimal> in = new LinkedHashMap<>();
        in.put(9L, new BigDecimal("30.00"));
        in.put(2L, new BigDecimal("70.00"));
        Map<Long, BigDecimal> out = ShareCalculator.custom(new BigDecimal("100.00"), in);
        assertThat(out.keySet()).containsExactly(2L, 9L);
        assertThat(out.get(2L).toPlainString()).isEqualTo("70.00");
    }

    @Test
    void custom_sumMismatch_messageShowsShortfall() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("50.00"), 2L, new BigDecimal("49.99"))))
                .isInstanceOfSatisfying(AppException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.SHARE_SUM_MISMATCH);
                    assertThat(e.getMessage())
                            .isEqualTo("Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).");
                });
    }

    @Test
    void custom_sumOver_messageSaysOver() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("1000.00"),
                Map.of(1L, new BigDecimal("500.00"), 2L, new BigDecimal("500.01"))))
                .isInstanceOfSatisfying(AppException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.SHARE_SUM_MISMATCH);
                    assertThat(e.getMessage())
                            .isEqualTo("Shares add up to ¥ 1,000.01, total is ¥ 1,000.00 (¥ 0.01 over).");
                });
    }

    @Test
    void custom_zeroShare_rejected() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("100.00"), 2L, new BigDecimal("0.00"))))
                .isInstanceOfSatisfying(AppException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.SHARE_TOO_SMALL);
                    assertThat(e.getMessage()).isEqualTo("Each share must be at least ¥ 0.01.");
                });
    }

    @Test
    void custom_emptyMap_rejected() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("1.00"), Map.of()))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION));
    }

    @Test
    void custom_scaleAboveTwo_rejected() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("1.00"), Map.of(1L, new BigDecimal("1.001"))))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.INVALID_AMOUNT));
    }

    @Test
    void custom_shareAboveMax_rejectedAsInvalidAmount() {
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("1000000.00"))))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.INVALID_AMOUNT));
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("100.00"),
                Map.of(1L, new BigDecimal("99999999999999999999.99"))))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.INVALID_AMOUNT));
    }

    @Test
    void custom_nullKey_rejectedAsValidation() {
        Map<Long, BigDecimal> in = new HashMap<>();
        in.put(null, new BigDecimal("1.00"));
        assertThatThrownBy(() -> ShareCalculator.custom(new BigDecimal("1.00"), in))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION));
    }
}

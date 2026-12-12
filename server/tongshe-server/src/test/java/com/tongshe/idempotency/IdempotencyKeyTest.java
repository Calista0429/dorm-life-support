package com.tongshe.idempotency;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.web.IdempotencyKey;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class IdempotencyKeyTest {

    private static MockHttpServletRequest withHeader(String value) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        if (value != null) {
            request.addHeader("Idempotency-Key", value);
        }
        return request;
    }

    @Test
    void missingHeader_rejected() {
        assertRejected(null);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "not-a-uuid", "1-1-1-1-1", "123e4567-e89b-12d3-a456-42661417400",
            "123e4567e89b12d3a456426614174000", "123e4567-e89b-12d3-a456-426614174000-"})
    void malformed_rejected(String value) {
        assertRejected(value);
    }

    @Test
    void uppercaseUuid_acceptedAndLowercased() {
        assertThat(IdempotencyKey.require(withHeader(" 123E4567-E89B-12D3-A456-426614174000 ")))
                .isEqualTo("123e4567-e89b-12d3-a456-426614174000");
    }

    private static void assertRejected(String value) {
        assertThatThrownBy(() -> IdempotencyKey.require(withHeader(value)))
                .isInstanceOfSatisfying(AppException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
                    assertThat(e.getMessage()).isEqualTo("Idempotency-Key header must be a UUID.");
                });
    }
}

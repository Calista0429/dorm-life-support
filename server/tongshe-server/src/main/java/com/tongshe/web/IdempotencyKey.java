package com.tongshe.web;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;

import java.util.Locale;
import java.util.regex.Pattern;

/** Reads and validates the {@code Idempotency-Key} header. */
public final class IdempotencyKey {

    public static final String HEADER = "Idempotency-Key";

    private static final Pattern UUID_FORM =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private IdempotencyKey() {
    }

    /** Returns the header as a lowercase canonical UUID; a missing, blank or malformed value is rejected. */
    public static String require(HttpServletRequest request) {
        String value = request.getHeader(HEADER);
        if (value == null || !UUID_FORM.matcher(value.trim()).matches()) {
            throw new AppException(ErrorCode.IDEMPOTENCY_KEY_REQUIRED, "Idempotency-Key header must be a UUID.");
        }
        return value.trim().toLowerCase(Locale.ROOT);
    }
}

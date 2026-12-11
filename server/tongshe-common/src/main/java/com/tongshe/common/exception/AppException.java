package com.tongshe.common.exception;

/**
 * A business error carrying an {@link ErrorCode}. Thrown by services, mapped to an HTTP response by the global handler.
 */
public class AppException extends RuntimeException {

    private final ErrorCode code;

    public AppException(ErrorCode code) {
        this(code, code.defaultMessage());
    }

    public AppException(ErrorCode code, String message) {
        super(message);
        this.code = code;
    }

    public ErrorCode code() {
        return code;
    }
}

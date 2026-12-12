package com.tongshe.web;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.result.Result;
import lombok.extern.slf4j.Slf4j;
import jakarta.validation.ConstraintViolationException;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.stream.Collectors;

/**
 * Turns every failure into a {@link Result} body whose HTTP status comes from the {@link ErrorCode}.
 * Unexpected exceptions are logged in full but never leak details to the client.
 */
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(AppException.class)
    public ResponseEntity<Result<Void>> handleApp(AppException ex) {
        return respond(ex.code(), ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Result<Void>> handleInvalidBody(MethodArgumentNotValidException ex) {
        String detail = ex.getBindingResult().getFieldErrors().stream()
                .map(GlobalExceptionHandler::describe)
                .collect(Collectors.joining("; "));
        return respond(ErrorCode.VALIDATION, detail.isEmpty() ? ErrorCode.VALIDATION.defaultMessage() : detail);
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<Result<Void>> handleInvalidParameter(HandlerMethodValidationException ex) {
        String detail = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(e -> r.getMethodParameter().getParameterName() + " " + e.getDefaultMessage()))
                .collect(Collectors.joining("; "));
        return respond(ErrorCode.VALIDATION, detail.isEmpty() ? ErrorCode.VALIDATION.defaultMessage() : detail);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Result<Void>> handleMalformed(Exception ex) {
        return respond(ErrorCode.VALIDATION, "Request is malformed");
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Result<Void>> handleMissingHeader(MissingRequestHeaderException ex) {
        if ("Idempotency-Key".equalsIgnoreCase(ex.getHeaderName())) {
            return respond(ErrorCode.IDEMPOTENCY_KEY_REQUIRED, ErrorCode.IDEMPOTENCY_KEY_REQUIRED.defaultMessage());
        }
        return respond(ErrorCode.VALIDATION, "Missing header " + ex.getHeaderName());
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<Result<Void>> handleNoResource(NoResourceFoundException ex) {
        return respond(ErrorCode.NOT_FOUND, ErrorCode.NOT_FOUND.defaultMessage());
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<Result<Void>> handleConstraintViolation(ConstraintViolationException ex) {
        String detail = ex.getConstraintViolations().stream()
                .map(v -> v.getPropertyPath() + " " + v.getMessage())
                .collect(Collectors.joining("; "));
        return respond(ErrorCode.VALIDATION, detail.isEmpty() ? ErrorCode.VALIDATION.defaultMessage() : detail);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Result<Void>> handleUnexpected(Exception ex) {
        if (ex instanceof ErrorResponse er) {
            // Framework errors (405, 415, missing parameter, ...) keep Spring's status; they are client mistakes.
            HttpStatusCode status = er.getStatusCode();
            ErrorCode code = status.is4xxClientError() ? ErrorCode.VALIDATION : ErrorCode.INTERNAL;
            String detail = er.getBody().getDetail();
            log.warn("Framework error {}: {}", status.value(), detail);
            String message = detail != null && status.is4xxClientError() ? detail : code.defaultMessage();
            return ResponseEntity.status(status).body(Result.error(code, message));
        }
        log.error("Unhandled exception", ex);
        return respond(ErrorCode.INTERNAL, ErrorCode.INTERNAL.defaultMessage());
    }

    private static String describe(FieldError e) {
        return e.getField() + " " + e.getDefaultMessage();
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<Result<Void>> handleTooLarge(org.springframework.web.multipart.MaxUploadSizeExceededException ex) {
        return respond(ErrorCode.FILE_TOO_LARGE, ErrorCode.FILE_TOO_LARGE.defaultMessage());
    }

    private static ResponseEntity<Result<Void>> respond(ErrorCode code, String message) {
        return ResponseEntity.status(code.status()).body(Result.error(code, message));
    }
}

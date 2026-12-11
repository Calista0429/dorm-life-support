package com.tongshe.web;

import com.tongshe.common.exception.BaseException;
import com.tongshe.common.result.Result;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Turns business exceptions into a {@link Result} error body.
 */
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler
    public Result<Void> exceptionHandler(BaseException ex) {
        log.error("Business exception: {}", ex.getMessage());
        return Result.error(ex.getMessage());
    }

}

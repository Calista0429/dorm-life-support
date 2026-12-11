package com.tongshe.common.result;

import com.tongshe.common.exception.ErrorCode;
import lombok.Data;

import java.io.Serializable;

/**
 * Response envelope. {@code code} is 1 on success and 0 on failure; failures also carry an {@code errorCode}.
 *
 * @param <T> payload type
 */
@Data
public class Result<T> implements Serializable {

    private Integer code;
    private String msg;
    private String errorCode;
    private T data;

    public static <T> Result<T> success() {
        Result<T> result = new Result<>();
        result.code = 1;
        return result;
    }

    public static <T> Result<T> success(T object) {
        Result<T> result = new Result<>();
        result.data = object;
        result.code = 1;
        return result;
    }

    public static <T> Result<T> error(ErrorCode errorCode, String msg) {
        Result<T> result = new Result<>();
        result.code = 0;
        result.errorCode = errorCode.name();
        result.msg = msg;
        return result;
    }
}

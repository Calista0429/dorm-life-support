package com.tongshe.web;

import com.tongshe.common.context.BaseContext;
import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;

/** The authenticated user of the current request, set by {@link AuthInterceptor}. */
public final class CurrentUser {

    private CurrentUser() {
    }

    public static long id() {
        Long id = BaseContext.getCurrentId();
        if (id == null) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        return id;
    }

    public static Long idOrNull() {
        return BaseContext.getCurrentId();
    }
}

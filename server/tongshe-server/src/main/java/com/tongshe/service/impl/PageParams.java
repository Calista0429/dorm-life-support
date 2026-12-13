package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;

/** The page and pageSize of a list request: null means page 1 and pageSize 10; pageSize is capped at 50. */
public record PageParams(int page, int pageSize) {

    public static final int MAX_PAGE_SIZE = 50;

    public static PageParams of(Integer page, Integer pageSize) {
        int p = page == null ? 1 : page;
        int size = pageSize == null ? 10 : pageSize;
        if (p < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new AppException(ErrorCode.VALIDATION, "page must be >= 1 and pageSize 1.." + MAX_PAGE_SIZE);
        }
        return new PageParams(p, size);
    }
}

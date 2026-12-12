package com.tongshe.service.impl;

import java.util.List;

/**
 * What an idempotent write is hashed on (R-9): the operation, the ids from the path and the body. Without the
 * operation and path ids, one key reused on two different endpoints with the same body would replay the wrong response.
 */
public record IdemRequest(String op, List<Long> pathIds, Object body) {

    public static IdemRequest of(String op, Object body, long... pathIds) {
        return new IdemRequest(op, java.util.Arrays.stream(pathIds).boxed().toList(), body);
    }
}

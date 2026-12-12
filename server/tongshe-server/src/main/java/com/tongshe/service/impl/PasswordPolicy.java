package com.tongshe.service.impl;

import java.nio.charset.StandardCharsets;

/** R15 password rules plus BCrypt's 72-byte input limit, which a 64-character CJK password can exceed. */
public final class PasswordPolicy {

    public static final int MIN_CHARS = 8;
    public static final int MAX_CHARS = 64;
    public static final int MAX_BYTES = 72;

    private PasswordPolicy() {
    }

    public static boolean lengthOk(String password) {
        return password.length() >= MIN_CHARS && password.length() <= MAX_CHARS;
    }

    public static boolean tooManyBytes(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES;
    }
}

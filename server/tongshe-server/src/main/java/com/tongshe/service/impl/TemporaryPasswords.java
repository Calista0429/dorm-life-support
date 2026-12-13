package com.tongshe.service.impl;

import java.security.SecureRandom;

/** M6: the one-time password an admin hands to a member. No look-alike characters (0/O, 1/l/I). */
public final class TemporaryPasswords {

    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    static final int LENGTH = 10;

    private TemporaryPasswords() {
    }

    public static String generate(SecureRandom random) {
        StringBuilder sb = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }
}

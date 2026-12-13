package com.tongshe.service.impl;

import org.junit.jupiter.api.Test;

import java.security.SecureRandom;

import static org.assertj.core.api.Assertions.assertThat;

class TemporaryPasswordsTest {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

    @Test
    void generate_alwaysTenCharsFromAlphabet_andPassesPolicy() {
        SecureRandom random = new SecureRandom();
        for (int i = 0; i < 1000; i++) {
            String password = TemporaryPasswords.generate(random);
            assertThat(password).hasSize(10);
            assertThat(password.chars()).allMatch(ch -> ALPHABET.indexOf(ch) >= 0);
            assertThat(PasswordPolicy.lengthOk(password)).isTrue();
            assertThat(PasswordPolicy.tooManyBytes(password)).isFalse();
        }
    }

    @Test
    void generate_consecutiveDrawsDiffer() {
        SecureRandom random = new SecureRandom();
        assertThat(TemporaryPasswords.generate(random)).isNotEqualTo(TemporaryPasswords.generate(random));
    }
}

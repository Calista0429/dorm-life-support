package com.tongshe.common.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.util.Locale;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.Test;

class MoneyTest {

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"1e3", "12.", "0.5e1", ".5", "0", "0.00", "-1", "1,000", " 12.50", "12.50 ", "12.50\n",
            "1000000", "12.345", "", "01", "١٢"})
    void parse_rejects(String raw) {
        assertThatThrownBy(() -> Money.parse(raw))
                .isInstanceOfSatisfying(AppException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.INVALID_AMOUNT));
    }

    @Test
    void parse_accepts() {
        assertThat(Money.parse("0.01")).isEqualTo(new BigDecimal("0.01"));
        assertThat(Money.parse("12.5")).isEqualTo(new BigDecimal("12.50"));
        assertThat(Money.parse("12.5").scale()).isEqualTo(2);
        assertThat(Money.parse("7").toPlainString()).isEqualTo("7.00");
        assertThat(Money.parse("999999.99")).isEqualTo(new BigDecimal("999999.99"));
    }

    @Test
    void format_alwaysTwoDecimals() {
        assertThat(Money.format(new BigDecimal("248.6"))).isEqualTo("248.60");
        assertThat(Money.format(new BigDecimal("5"))).isEqualTo("5.00");
    }

    @Test
    void format_scaleAboveTwo_throws() {
        assertThatThrownBy(() -> Money.format(new BigDecimal("1.005"))).isInstanceOf(ArithmeticException.class);
    }

    @Test
    void display_ignoresDefaultLocale() {
        Locale original = Locale.getDefault();
        try {
            Locale.setDefault(Locale.GERMANY);
            assertThat(Money.display(new BigDecimal("1000.00"))).isEqualTo("¥ 1,000.00");
        } finally {
            Locale.setDefault(original);
        }
    }
}

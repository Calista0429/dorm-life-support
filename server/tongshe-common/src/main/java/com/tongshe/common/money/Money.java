package com.tongshe.common.money;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Strict parsing and formatting of money amounts. Amounts are always {@link BigDecimal} with scale 2.
 */
public final class Money {

    private static final Pattern AMOUNT = Pattern.compile("^(0|[1-9]\\d{0,5})(\\.\\d{1,2})?$");

    private Money() {
    }

    /**
     * Parses an input amount. Accepts only the API format (no whitespace, no exponent, at most 999999.99) and
     * requires a value above zero.
     *
     * @return the amount with scale 2
     * @throws AppException {@code INVALID_AMOUNT} for null or anything else not accepted
     */
    public static BigDecimal parse(String raw) {
        if (raw == null || !AMOUNT.matcher(raw).matches()) {
            throw new AppException(ErrorCode.INVALID_AMOUNT);
        }
        BigDecimal value = new BigDecimal(raw).setScale(2);
        if (value.signum() <= 0) {
            throw new AppException(ErrorCode.INVALID_AMOUNT);
        }
        return value;
    }

    /**
     * Formats an amount with exactly 2 decimals, e.g. {@code 248.60}.
     *
     * @throws ArithmeticException if the amount has more than 2 decimals
     */
    public static String format(BigDecimal amount) {
        return amount.setScale(2).toPlainString();
    }

    /** Display form with thousands separators, e.g. {@code ¥ 1,248.60}. */
    public static String display(BigDecimal amount) {
        return "¥ " + String.format(Locale.ROOT, "%,.2f", amount.setScale(2));
    }
}

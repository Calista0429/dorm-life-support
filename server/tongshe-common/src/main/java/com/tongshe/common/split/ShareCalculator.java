package com.tongshe.common.split;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.money.Money;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Splits an expense total between participants, working in whole cents so no rounding is ever needed.
 */
public final class ShareCalculator {

    private static final BigDecimal ONE_CENT = new BigDecimal("0.01");
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("999999.99");
    private static final String TOO_SMALL = "Each share must be at least " + Money.display(ONE_CENT) + ".";

    private ShareCalculator() {
    }

    /**
     * Equal split: {@code base = cents / n}, and the first {@code cents % n} users (ascending id) get one extra cent.
     *
     * @return shares keyed by ascending userId
     */
    public static LinkedHashMap<Long, BigDecimal> equal(BigDecimal total, Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION, "Choose at least one participant");
        }
        Set<Long> unique = new HashSet<>(userIds);
        if (unique.size() != userIds.size() || unique.contains(null)) {
            throw new AppException(ErrorCode.VALIDATION, "Participants must be unique");
        }
        long cents = toCents(total);
        int n = unique.size();
        long base = cents / n;
        long remainder = cents % n;
        if (base < 1) {
            throw new AppException(ErrorCode.SHARE_TOO_SMALL, TOO_SMALL);
        }
        LinkedHashMap<Long, BigDecimal> result = new LinkedHashMap<>();
        long i = 0;
        for (Long id : unique.stream().sorted().toList()) {
            result.put(id, fromCents(base + (i++ < remainder ? 1 : 0)));
        }
        return result;
    }

    /**
     * Custom split: every share is at least 0.01 and the shares add up to the total exactly.
     *
     * @return shares keyed by ascending userId
     */
    public static LinkedHashMap<Long, BigDecimal> custom(BigDecimal total, Map<Long, BigDecimal> amounts) {
        if (amounts == null || amounts.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION, "Choose at least one participant");
        }
        if (amounts.keySet().stream().anyMatch(Objects::isNull)) {
            throw new AppException(ErrorCode.VALIDATION, "Participants must be unique");
        }
        long sum = 0;
        for (BigDecimal amount : amounts.values()) {
            if (amount == null || amount.scale() > 2) {
                throw new AppException(ErrorCode.INVALID_AMOUNT);
            }
            if (amount.compareTo(MAX_AMOUNT) > 0) {
                throw new AppException(ErrorCode.INVALID_AMOUNT);
            }
            if (amount.compareTo(ONE_CENT) < 0) {
                throw new AppException(ErrorCode.SHARE_TOO_SMALL, TOO_SMALL);
            }
            sum += toCents(amount);
        }
        long totalCents = toCents(total);
        if (sum != totalCents) {
            long diff = Math.abs(totalCents - sum);
            throw new AppException(ErrorCode.SHARE_SUM_MISMATCH,
                    "Shares add up to %s, total is %s (%s %s).".formatted(Money.display(fromCents(sum)),
                            Money.display(total), Money.display(fromCents(diff)), sum < totalCents ? "short" : "over"));
        }
        LinkedHashMap<Long, BigDecimal> result = new LinkedHashMap<>();
        List<Long> ids = amounts.keySet().stream().sorted().toList();
        for (Long id : ids) {
            result.put(id, amounts.get(id).setScale(2));
        }
        return result;
    }

    private static long toCents(BigDecimal amount) {
        return amount.setScale(2).movePointRight(2).longValueExact();
    }

    private static BigDecimal fromCents(long cents) {
        return BigDecimal.valueOf(cents, 2);
    }
}

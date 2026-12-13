package com.tongshe.service.impl;

import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;

import java.util.List;

/** R14 aggregates over the current shares of one expense. */
public final class ExpenseStates {

    private ExpenseStates() {
    }

    public static int confirmedCount(List<ExpenseShare> shares) {
        return (int) shares.stream().filter(s -> s.getConfirmStatus() == ConfirmStatus.CONFIRMED).count();
    }

    public static boolean allConfirmed(List<ExpenseShare> shares) {
        return !shares.isEmpty() && confirmedCount(shares) == shares.size();
    }

    /** SETTLED when every share is SETTLED/ADVANCED; PARTIAL when some non-payer share is SETTLED; else UNPAID. */
    public static String paymentState(List<ExpenseShare> shares, long payerId) {
        boolean allSettled = shares.stream().allMatch(ExpenseStates::isSettledOrAdvanced);
        if (allSettled) {
            return "SETTLED";
        }
        boolean someNonPayerSettled = shares.stream()
                .anyMatch(s -> s.getUserId() != payerId && s.getPaymentStatus() == SharePaymentStatus.SETTLED);
        return someNonPayerSettled ? "PARTIAL" : "UNPAID";
    }

    /** Shares already in SETTLED or ADVANCED, as shown on purchase cards and linked repair costs. */
    public static int settledCount(List<ExpenseShare> shares) {
        return (int) shares.stream().filter(ExpenseStates::isSettledOrAdvanced).count();
    }

    private static boolean isSettledOrAdvanced(ExpenseShare s) {
        return s.getPaymentStatus() == SharePaymentStatus.SETTLED || s.getPaymentStatus() == SharePaymentStatus.ADVANCED;
    }
}

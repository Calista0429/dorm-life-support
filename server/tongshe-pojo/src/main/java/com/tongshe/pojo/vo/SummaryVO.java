package com.tongshe.pojo.vo;

import java.math.BigDecimal;

/** The first block is scoped to {@code month} (YYYY-MM); the {@code outstanding*} fields cover all months. */
public record SummaryVO(String month, BigDecimal totalAmount, int expenseCount, int activeMemberCount,
                        BigDecimal perPerson, BigDecimal myShare, BigDecimal mySettled, BigDecimal myToPay,
                        BigDecimal myPendingVerify,
                        int outstandingToConfirmCount, BigDecimal outstandingToPay, BigDecimal outstandingPendingVerify) {
}

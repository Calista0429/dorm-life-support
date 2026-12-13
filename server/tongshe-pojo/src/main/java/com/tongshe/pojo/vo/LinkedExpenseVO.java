package com.tongshe.pojo.vo;

import java.math.BigDecimal;

/** An ACTIVE expense recorded against a repair ticket. */
public record LinkedExpenseVO(long id, String code, String title, BigDecimal totalAmount, int settledCount,
                              int participantCount, String paymentState) {
}

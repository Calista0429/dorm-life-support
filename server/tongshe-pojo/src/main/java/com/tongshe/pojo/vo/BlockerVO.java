package com.tongshe.pojo.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Why a member isn't settled: one row per (expense, reason). {@code reason} is UNPAID, PAYMENT_PENDING, OWED,
 * TO_VERIFY or RECORDED. A mutable bean because MyBatis maps rows straight into it.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BlockerVO {
    private long expenseId;
    private String code;
    private String title;
    private LocalDate occurredOn;
    private String reason;
    private BigDecimal amount;
}

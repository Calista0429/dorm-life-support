package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExpenseShare {
    private Long id;
    private Long expenseId;
    private Integer expenseVersion;
    private Long userId;
    private BigDecimal amount;
    private ConfirmStatus confirmStatus;
    private SharePaymentStatus paymentStatus;
    /** Not a column: filled by queries that join `user`. */
    private String userName;
}

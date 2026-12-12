package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.Category;
import com.tongshe.pojo.enums.ExpenseStatus;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

/** An expense joined with its payer's name, as the ledger query returns it. */
@Data
public class LedgerExpenseRow {
    private Long id;
    private String code;
    private String title;
    private Category category;
    private BigDecimal totalAmount;
    private Long payerId;
    private String payerName;
    private LocalDate occurredOn;
    private ExpenseStatus status;
}

package com.tongshe.pojo.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExpenseItem {
    private Long id;
    private Long expenseId;
    private String name;
    /** Free text such as "2 bottles"; null when not given. */
    private String quantity;
    private BigDecimal amount;
}

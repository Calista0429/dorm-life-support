package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Expense {
    private Long id;
    private Long roomId;
    private String code;
    private String title;
    private Category category;
    private BigDecimal totalAmount;
    private Long payerId;
    private LocalDate occurredOn;
    private String note;
    private SplitMethod splitMethod;
    private Long attachmentId;
    private Integer version;
    private ExpenseStatus status;
    private String voidReason;
    private Long repairId;
    private Long createdBy;
    private Instant createdAt;
    private Instant updatedAt;
}

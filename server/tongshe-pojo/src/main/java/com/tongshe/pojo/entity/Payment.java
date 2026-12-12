package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Payment {
    private Long id;
    private Long roomId;
    private Long expenseId;
    private Long shareId;
    private Long payerUserId;
    private Long payeeUserId;
    private BigDecimal amount;
    private Instant paidAt;
    private PaymentMethod method;
    private Long attachmentId;
    private PaymentStatus status;
    private String rejectReason;
    private Instant createdAt;
    private Instant verifiedAt;
    /** Not a column: filled by queries that join `user` on the payee. */
    private String payeeName;
}

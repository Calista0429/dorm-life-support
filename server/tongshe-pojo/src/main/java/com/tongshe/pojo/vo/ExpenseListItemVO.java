package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.Category;
import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.ExpenseStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One row of the ledger. The {@code my*} fields are null when the caller has no current share. */
public record ExpenseListItemVO(long id, String code, String title, Category category, BigDecimal totalAmount,
                                long payerId, String payerName, LocalDate occurredOn, ExpenseStatus status,
                                BigDecimal myShare, ConfirmStatus myConfirmStatus, SharePaymentStatus myPaymentStatus,
                                int confirmedCount, int participantCount, boolean allConfirmed, String paymentState) {
}

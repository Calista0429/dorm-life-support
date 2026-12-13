package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.Category;
import com.tongshe.pojo.enums.ExpenseStatus;
import com.tongshe.pojo.enums.SplitMethod;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record ExpenseDetailVO(long id, String code, String title, Category category, BigDecimal totalAmount,
                              PersonVO payer, LocalDate occurredOn, String note, AttachmentVO attachment,
                              SplitMethod splitMethod, int version, ExpenseStatus status, String voidReason,
                              PersonVO createdBy, Instant createdAt, int confirmedCount, int participantCount,
                              boolean allConfirmed, String paymentState, List<ShareVO> shares,
                              List<EventVO> events, PermissionsVO permissions, List<ItemVO> items,
                              RepairRefVO repair) {
}

package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.RepairStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record OverviewVO(SummaryVO summary, List<ToConfirmItem> toConfirm, List<ToVerifyItem> toVerify,
                         List<ExpenseListItemVO> recentExpenses, List<ActivityItem> activity,
                         List<RepairTask> repairTasks) {

    public record ToConfirmItem(long expenseId, String title, BigDecimal myShare) {
    }

    public record ToVerifyItem(long paymentId, long expenseId, String title, String fromName, BigDecimal amount) {
    }

    /** {@code kind} is REVIEW or FOLLOW. */
    public record RepairTask(long repairId, String title, RepairStatus status, String kind) {
    }

    /** Expense rows carry the expense fields, repair rows (type REPAIR_UPDATE) the repair ones; the other pair is null. */
    public record ActivityItem(String type, String actorName, Long expenseId, String expenseTitle, Long repairId,
                               String repairTitle, Map<String, Object> payload, Instant createdAt) {
    }
}

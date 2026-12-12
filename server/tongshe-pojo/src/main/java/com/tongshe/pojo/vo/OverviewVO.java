package com.tongshe.pojo.vo;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record OverviewVO(SummaryVO summary, List<ToConfirmItem> toConfirm, List<ToVerifyItem> toVerify,
                         List<ExpenseListItemVO> recentExpenses, List<ActivityItem> activity) {

    public record ToConfirmItem(long expenseId, String title, BigDecimal myShare) {
    }

    public record ToVerifyItem(long paymentId, long expenseId, String title, String fromName, BigDecimal amount) {
    }

    public record ActivityItem(String type, String actorName, long expenseId, String expenseTitle,
                               Map<String, Object> payload, Instant createdAt) {
    }
}

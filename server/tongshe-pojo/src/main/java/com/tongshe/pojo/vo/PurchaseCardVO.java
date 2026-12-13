package com.tongshe.pojo.vo;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** One purchase (an ACTIVE expense with items) on the purchases list; {@code items} holds the first three by id. */
public record PurchaseCardVO(long expenseId, String code, String title, String payerName, LocalDate occurredOn,
                             BigDecimal totalAmount, int itemCount, List<Item> items, int settledCount,
                             int participantCount, String paymentState) {

    public record Item(String name, String quantity, BigDecimal amount) {
    }
}

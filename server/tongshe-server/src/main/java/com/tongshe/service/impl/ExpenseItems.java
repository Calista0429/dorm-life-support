package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.money.Money;
import com.tongshe.pojo.dto.ExpenseUpsertDTO;
import com.tongshe.pojo.entity.ExpenseItem;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** P1 (item shape) and P2 (items add up to the total). Pure: no database. */
final class ExpenseItems {

    static final int MAX_ITEMS = 20;
    static final int MAX_NAME = 40;
    static final int MAX_QUANTITY = 20;

    private ExpenseItems() {
    }

    /** Normalised rows (no ids, no expense id) in request order; empty when there are no items. */
    static List<ExpenseItem> validate(List<ExpenseUpsertDTO.Item> items, BigDecimal total) {
        if (items == null || items.isEmpty()) {
            return List.of();
        }
        if (items.size() > MAX_ITEMS) {
            throw new AppException(ErrorCode.VALIDATION, "At most " + MAX_ITEMS + " items");
        }
        List<ExpenseItem> rows = new ArrayList<>();
        BigDecimal sum = BigDecimal.ZERO;
        for (ExpenseUpsertDTO.Item item : items) {
            if (item == null) {
                throw new AppException(ErrorCode.VALIDATION, "Every item needs a name and an amount");
            }
            String name = item.name() == null ? "" : item.name().strip();
            if (name.isEmpty() || name.length() > MAX_NAME) {
                throw new AppException(ErrorCode.VALIDATION, "Item name must be 1 to " + MAX_NAME + " characters");
            }
            String quantity = item.quantity() == null || item.quantity().isBlank() ? null : item.quantity().strip();
            if (quantity != null && quantity.length() > MAX_QUANTITY) {
                throw new AppException(ErrorCode.VALIDATION,
                        "Item quantity must be at most " + MAX_QUANTITY + " characters");
            }
            BigDecimal amount = Money.parse(item.amount());
            sum = sum.add(amount);
            rows.add(ExpenseItem.builder().name(name).quantity(quantity).amount(amount).build());
        }
        int cmp = sum.compareTo(total);
        if (cmp != 0) {
            throw new AppException(ErrorCode.ITEM_SUM_MISMATCH, "Items add up to %s, total is %s (%s %s)."
                    .formatted(Money.display(sum), Money.display(total), Money.display(sum.subtract(total).abs()),
                            cmp < 0 ? "short" : "over"));
        }
        return rows;
    }
}

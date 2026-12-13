package com.tongshe.pojo.dto;

import com.tongshe.pojo.enums.Category;
import com.tongshe.pojo.enums.SplitMethod;

import java.time.LocalDate;
import java.util.List;

/** Edit payload: the {@link ExpenseUpsertDTO} fields plus the version the user was looking at (R7). */
public record ExpenseUpdateDTO(Integer version, String title, String amount, Category category, Long payerId,
                               LocalDate occurredOn, String note, Long attachmentId, SplitMethod splitMethod,
                               List<ExpenseUpsertDTO.Participant> participants,
                               List<ExpenseUpsertDTO.Item> items) {

    public ExpenseUpsertDTO toUpsert() {
        return new ExpenseUpsertDTO(title, amount, category, payerId, occurredOn, note, attachmentId, splitMethod,
                participants, items, null);
    }
}

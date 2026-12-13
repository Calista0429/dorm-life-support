package com.tongshe.pojo.dto;

import com.tongshe.pojo.enums.Category;
import com.tongshe.pojo.enums.SplitMethod;

import java.time.LocalDate;
import java.util.List;

/**
 * Create/edit payload. Money fields are strings parsed by {@code Money.parse}; everything is validated in the
 * service so that the rules hold for every caller, not only for the controller.
 */
public record ExpenseUpsertDTO(String title, String amount, Category category, Long payerId, LocalDate occurredOn,
                               String note, Long attachmentId, SplitMethod splitMethod,
                               List<Participant> participants, List<Item> items, Long repairId) {

    /** Optional itemised line; {@code quantity} is free text. */
    public record Item(String name, String quantity, String amount) {
    }

    /** {@code amount} is required iff the split method is CUSTOM. */
    public record Participant(Long userId, String amount) {
    }
}

package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.RepairStatus;

import java.time.Instant;
import java.util.List;

/** {@code updates} are newest first, {@code linkedExpenses} ordered by id. */
public record RepairDetailVO(long id, String code, String title, String location, String description,
                             RepairStatus status, PersonVO reporter, String assigneeName, String assigneePhone,
                             Instant createdAt, Instant updatedAt, Instant closedAt, List<AttachmentVO> photos,
                             List<RepairUpdateVO> updates, List<LinkedExpenseVO> linkedExpenses,
                             RepairPermissionsVO permissions) {
}

package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.RepairStatus;

import java.time.Instant;

public record RepairCardVO(long id, String code, String title, String location, RepairStatus status,
                           String reporterName, String assigneeName, Instant createdAt, Instant updatedAt,
                           Instant closedAt, boolean hasLinkedCost) {
}

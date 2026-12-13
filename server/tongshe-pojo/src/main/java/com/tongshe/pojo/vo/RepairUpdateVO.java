package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.RepairStatus;

import java.time.Instant;

public record RepairUpdateVO(long id, String actorName, RepairStatus fromStatus, RepairStatus toStatus, String note,
                             Instant createdAt) {
}

package com.tongshe.pojo.dto;

import com.tongshe.pojo.enums.RepairStatus;

public record RepairStatusDTO(RepairStatus expectedStatus, RepairStatus toStatus, String note) {
}

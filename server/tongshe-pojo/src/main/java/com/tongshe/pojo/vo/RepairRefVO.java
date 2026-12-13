package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.RepairStatus;

/** The repair ticket an expense is linked to. */
public record RepairRefVO(long id, String code, String title, RepairStatus status) {
}

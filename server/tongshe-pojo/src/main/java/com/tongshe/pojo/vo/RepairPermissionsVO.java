package com.tongshe.pojo.vo;

public record RepairPermissionsVO(boolean canAdvance, boolean canReview, boolean canWithdraw, boolean hasLinkedCosts,
                                  boolean canAddNote, boolean canEditAssignee, boolean canAddPhoto,
                                  boolean canRecordCost) {
}

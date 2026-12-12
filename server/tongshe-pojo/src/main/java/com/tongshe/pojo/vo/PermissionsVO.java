package com.tongshe.pojo.vo;

import java.util.List;

public record PermissionsVO(boolean canConfirm, boolean canDispute, boolean canPay, boolean canEdit,
                            boolean canEditAmounts, boolean canVoid, List<Long> verifiablePaymentIds) {
}

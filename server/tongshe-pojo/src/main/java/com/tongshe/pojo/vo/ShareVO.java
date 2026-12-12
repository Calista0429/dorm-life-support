package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;

import java.math.BigDecimal;

public record ShareVO(long shareId, long userId, String name, BigDecimal amount, ConfirmStatus confirmStatus,
                      SharePaymentStatus paymentStatus, boolean isPayer, PaymentVO activePayment) {
}

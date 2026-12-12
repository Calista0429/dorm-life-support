package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.PaymentMethod;
import com.tongshe.pojo.enums.PaymentStatus;

import java.math.BigDecimal;
import java.time.Instant;

public record PaymentVO(long id, BigDecimal amount, String payeeName, Instant paidAt, PaymentMethod method,
                        PaymentStatus status, Long attachmentId) {
}

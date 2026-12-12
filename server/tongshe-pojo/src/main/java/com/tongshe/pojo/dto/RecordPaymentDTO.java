package com.tongshe.pojo.dto;

import com.tongshe.pojo.enums.PaymentMethod;

import java.time.Instant;

/** Body of "record payment". The amount is never taken from the client; fields are validated by the service. */
public record RecordPaymentDTO(Integer version, Instant paidAt, PaymentMethod method, Long attachmentId,
                               Boolean acknowledged) {
}

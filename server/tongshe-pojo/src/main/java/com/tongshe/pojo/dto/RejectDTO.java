package com.tongshe.pojo.dto;

/** Why the payee rejects a payment; trimmed, 1-200 characters, checked by the service. */
public record RejectDTO(String reason) {
}

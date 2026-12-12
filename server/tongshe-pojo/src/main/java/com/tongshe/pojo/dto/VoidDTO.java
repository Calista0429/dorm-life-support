package com.tongshe.pojo.dto;

/** Why the expense is voided; trimmed, 1-200 characters, checked by the service. */
public record VoidDTO(String reason) {
}

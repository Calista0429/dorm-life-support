package com.tongshe.pojo.dto;

/** {@code reason} is trimmed and must be 1 to 200 characters; checked by the service. */
public record DisputeDTO(Integer version, String reason) {
}

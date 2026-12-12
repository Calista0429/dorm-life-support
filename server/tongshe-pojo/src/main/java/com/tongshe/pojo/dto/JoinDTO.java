package com.tongshe.pojo.dto;

/**
 * Registration fields for joining without a token. Nothing is annotated: with a token the body is ignored, so the
 * service validates the fields only when it needs them.
 */
public record JoinDTO(String name, String account, String password) {
}

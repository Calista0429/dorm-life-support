package com.tongshe.pojo.vo;

import java.time.Instant;

public record InviteVO(String code, Instant expiresAt) {
}

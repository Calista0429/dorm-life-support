package com.tongshe.pojo.vo;

/** {@link AuthResult} plus the room that was joined. */
public record JoinResultVO(String token, UserVO user, long roomId) {
}

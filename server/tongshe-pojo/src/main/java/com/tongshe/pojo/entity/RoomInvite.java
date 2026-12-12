package com.tongshe.pojo.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomInvite {
    private Long id;
    private Long roomId;
    private String code;
    private Instant expiresAt;
    private boolean revoked;
    private Long createdBy;
    private Instant createdAt;
}

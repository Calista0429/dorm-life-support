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
public class IdempotencyRecord {
    private Long id;
    private Long userId;
    private String idemKey;
    private String requestHash;
    private String responseJson;
    private Instant createdAt;
}

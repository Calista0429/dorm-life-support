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
public class User {
    private Long id;
    private String name;
    private String account;
    private String passwordHash;
    private Instant createdAt;
    private int tokenVersion;
    private boolean mustChangePassword;
}

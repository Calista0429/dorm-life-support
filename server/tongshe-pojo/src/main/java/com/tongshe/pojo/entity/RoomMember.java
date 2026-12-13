package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.MemberStatus;
import com.tongshe.pojo.enums.Role;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomMember {
    private Long id;
    private Long roomId;
    private Long userId;
    private Role role;
    private MemberStatus status;
    private Instant joinedAt;
    private Instant leftAt;
}

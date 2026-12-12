package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.Role;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** A room member. A mutable bean because MyBatis maps rows straight into it. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MemberVO {
    private long userId;
    private String name;
    private Role role;
    private Instant joinedAt;
}

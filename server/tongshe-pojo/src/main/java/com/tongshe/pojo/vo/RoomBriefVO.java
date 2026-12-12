package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.Role;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** A room the user belongs to. A mutable bean because MyBatis maps rows straight into it. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class RoomBriefVO {
    private long roomId;
    private String apartment;
    private String building;
    private String roomNo;
    private Role role;
}

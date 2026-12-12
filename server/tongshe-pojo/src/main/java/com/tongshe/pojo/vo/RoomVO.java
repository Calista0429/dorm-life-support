package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.Role;

import java.util.List;

public record RoomVO(long id, String apartment, String building, String roomNo, String timezone, Role myRole,
                     List<MemberVO> members) {
}

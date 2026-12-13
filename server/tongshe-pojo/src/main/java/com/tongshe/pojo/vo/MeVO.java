package com.tongshe.pojo.vo;

import java.util.List;

public record MeVO(long id, String name, String account, boolean mustChangePassword, List<RoomBriefVO> rooms) {
}

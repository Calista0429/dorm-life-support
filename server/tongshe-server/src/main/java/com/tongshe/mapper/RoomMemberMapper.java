package com.tongshe.mapper;

import com.tongshe.pojo.entity.RoomMember;
import com.tongshe.pojo.vo.RoomBriefVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface RoomMemberMapper {
    RoomMember findActive(@Param("roomId") long roomId, @Param("userId") long userId);

    List<RoomBriefVO> findRoomsOfUser(@Param("userId") long userId);

    int countActive(@Param("roomId") long roomId);

    void insert(RoomMember member);
}

package com.tongshe.mapper;

import com.tongshe.pojo.vo.BlockerVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface MemberBlockerMapper {
    /** M1: what keeps the user from being settled in the room, newest first. Empty means settled. */
    List<BlockerVO> findBlockers(@Param("roomId") long roomId, @Param("userId") long userId);
}

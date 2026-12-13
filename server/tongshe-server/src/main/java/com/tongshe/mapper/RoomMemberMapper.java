package com.tongshe.mapper;

import com.tongshe.pojo.entity.RoomMember;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.MemberVO;
import com.tongshe.pojo.vo.RoomBriefVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.Instant;
import java.util.List;

@Mapper
public interface RoomMemberMapper {
    RoomMember findActive(@Param("roomId") long roomId, @Param("userId") long userId);

    List<RoomBriefVO> findRoomsOfUser(@Param("userId") long userId);

    int countActive(@Param("roomId") long roomId);

    /** Active members ordered by join time, then id. */
    List<MemberVO> findActiveMembers(@Param("roomId") long roomId);

    /** Name of the earliest-joined active admin, or null. */
    String findAdminName(@Param("roomId") long roomId);

    void insert(RoomMember member);

    /** Marks an ACTIVE member as LEFT. Returns 0 when the user is not ACTIVE in the room. */
    int markLeft(@Param("roomId") long roomId, @Param("userId") long userId, @Param("at") Instant at);

    /** Returns 0 when the user is not ACTIVE in the room. */
    int updateRole(@Param("roomId") long roomId, @Param("userId") long userId, @Param("role") Role role);

    /** Re-activates a member who had left, as MEMBER. Returns 0 when there is no LEFT row. */
    int reactivate(@Param("roomId") long roomId, @Param("userId") long userId, @Param("joinedAt") Instant joinedAt);
}

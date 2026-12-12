package com.tongshe.mapper;

import com.tongshe.pojo.entity.RoomInvite;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.Instant;

@Mapper
public interface RoomInviteMapper {
    RoomInvite findByCode(@Param("code") String code);

    /** The newest invite of the room that is not revoked and not expired at {@code now}, or null. */
    RoomInvite findCurrent(@Param("roomId") long roomId, @Param("now") Instant now);

    void insert(RoomInvite invite);

    int revokeAll(@Param("roomId") long roomId);
}

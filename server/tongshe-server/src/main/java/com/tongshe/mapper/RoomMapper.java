package com.tongshe.mapper;

import com.tongshe.pojo.entity.Room;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RoomMapper {
    Room findById(@Param("id") long id);

    void insert(Room room);

    /** Locks the room row until the transaction ends (SELECT ... FOR UPDATE). Serializes writers that must not interleave. */
    Long lockById(@Param("id") long id);
}

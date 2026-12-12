package com.tongshe.mapper;

import com.tongshe.pojo.entity.Room;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface RoomMapper {
    Room findById(@Param("id") long id);

    void insert(Room room);
}

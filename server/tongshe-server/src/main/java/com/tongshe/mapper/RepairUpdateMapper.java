package com.tongshe.mapper;

import com.tongshe.pojo.entity.RepairUpdate;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/** Q10: the timeline is insert-only, so this mapper has no update or delete statement. */
@Mapper
public interface RepairUpdateMapper {
    void insert(RepairUpdate update);

    /** Newest first, with the actor's name. */
    List<RepairUpdate> findByRepair(@Param("repairId") long repairId);

    /** The newest update in the room that carries a note, with the actor's name and the ticket's title; null if none. */
    RepairUpdate findLatestNote(@Param("roomId") long roomId);
}

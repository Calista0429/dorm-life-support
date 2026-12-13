package com.tongshe.mapper;

import com.tongshe.pojo.entity.Attachment;
import com.tongshe.pojo.entity.RepairPhoto;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface RepairPhotoMapper {
    void insert(RepairPhoto photo);

    int countByRepair(@Param("repairId") long repairId);

    /** The ticket's photos as attachments, in the order they were added. */
    List<Attachment> findAttachmentsByRepair(@Param("repairId") long repairId);
}

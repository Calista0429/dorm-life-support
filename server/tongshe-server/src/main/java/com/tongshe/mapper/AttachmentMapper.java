package com.tongshe.mapper;

import com.tongshe.pojo.entity.Attachment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AttachmentMapper {
    void insert(Attachment attachment);

    Attachment findInRoom(@Param("id") long id, @Param("roomId") long roomId);
}

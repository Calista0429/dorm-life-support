package com.tongshe.mapper;

import com.tongshe.pojo.entity.IdempotencyRecord;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface IdempotencyMapper {
    IdempotencyRecord find(@Param("userId") long userId, @Param("key") String key);

    void insert(IdempotencyRecord record);
}

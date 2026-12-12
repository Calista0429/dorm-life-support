package com.tongshe.mapper;

import com.tongshe.pojo.entity.User;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface UserMapper {
    User findByAccount(@Param("account") String account);

    User findById(@Param("id") long id);

    int count();

    void insert(User user);
}

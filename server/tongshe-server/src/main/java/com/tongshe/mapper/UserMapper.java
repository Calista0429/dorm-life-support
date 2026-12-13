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

    /** Sets a new hash and the forced-change flag, and bumps token_version so every earlier token stops working. */
    int updatePassword(@Param("id") long id, @Param("hash") String hash, @Param("mustChange") boolean mustChange);
}

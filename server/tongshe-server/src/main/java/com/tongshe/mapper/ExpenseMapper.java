package com.tongshe.mapper;

import com.tongshe.pojo.entity.Expense;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ExpenseMapper {
    void insert(Expense expense);

    Expense findInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** The highest sequence number among the room's codes starting with {@code prefix} (e.g. {@code E-202612-}); 0 if none. */
    int maxSequence(@Param("roomId") long roomId, @Param("prefix") String prefix);
}

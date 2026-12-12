package com.tongshe.mapper;

import com.tongshe.pojo.entity.ExpenseShare;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface ExpenseShareMapper {
    void insert(ExpenseShare share);

    /** The shares of one version, ordered by userId, with the member's name. */
    List<ExpenseShare> findByVersion(@Param("expenseId") long expenseId, @Param("version") int version);
}

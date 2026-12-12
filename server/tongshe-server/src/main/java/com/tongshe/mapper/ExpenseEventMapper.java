package com.tongshe.mapper;

import com.tongshe.pojo.entity.ExpenseEvent;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface ExpenseEventMapper {
    void insert(ExpenseEvent event);

    /** Newest first, with the actor's name. */
    List<ExpenseEvent> findByExpense(@Param("expenseId") long expenseId);
}

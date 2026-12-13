package com.tongshe.mapper;

import com.tongshe.pojo.entity.ExpenseItem;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface ExpenseItemMapper {
    void insert(ExpenseItem item);

    void deleteByExpense(@Param("expenseId") long expenseId);

    /** In insertion order. */
    List<ExpenseItem> findByExpense(@Param("expenseId") long expenseId);

    /** Items of several expenses at once, ordered by id. */
    List<ExpenseItem> findByExpenses(@Param("expenseIds") List<Long> expenseIds);
}

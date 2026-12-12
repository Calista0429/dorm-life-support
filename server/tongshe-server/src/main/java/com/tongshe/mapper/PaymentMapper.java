package com.tongshe.mapper;

import com.tongshe.pojo.entity.Payment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface PaymentMapper {
    /** PENDING_VERIFY and VERIFIED payments of the expense, with the payee's name. */
    List<Payment> findLiveByExpense(@Param("expenseId") long expenseId);
}

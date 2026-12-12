package com.tongshe.mapper;

import com.tongshe.pojo.entity.ExpenseShare;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface ExpenseShareMapper {
    void insert(ExpenseShare share);

    /** PENDING or DISPUTED to CONFIRMED. Returns the rows changed (0 if a race already moved the share). */
    int confirm(@Param("id") long id);

    /** PENDING to DISPUTED. Returns the rows changed. */
    int dispute(@Param("id") long id);

    /** The shares of one version, ordered by userId, with the member's name. */
    List<ExpenseShare> findByVersion(@Param("expenseId") long expenseId, @Param("version") int version);

    /** Back to UNPAID after a cancelled payment (R8). Returns the rows changed. */
    int resetUnpaid(@Param("id") long id);

    /** Conditional payment_status change (R10, R11). Returns the rows changed; 0 means someone else got there first. */
    int transition(@Param("id") long id, @Param("from") com.tongshe.pojo.enums.SharePaymentStatus from,
                   @Param("to") com.tongshe.pojo.enums.SharePaymentStatus to);
}

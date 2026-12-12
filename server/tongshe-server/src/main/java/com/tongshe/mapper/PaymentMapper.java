package com.tongshe.mapper;

import com.tongshe.pojo.entity.Payment;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface PaymentMapper {
    /** PENDING_VERIFY and VERIFIED payments of the expense, with the payee's name. */
    List<Payment> findLiveByExpense(@Param("expenseId") long expenseId);

    /** R-12: moves every payment of {@code oldShareId} to the carried-forward share row. */
    int repoint(@Param("oldShareId") long oldShareId, @Param("newShareId") long newShareId);

    /** PENDING_VERIFY to CANCELLED (R8). Returns the rows changed. */
    int cancelPending(@Param("id") long id);

    void insert(Payment payment);

    /** The payment if it belongs to the room, with the payee's name; null otherwise. */
    Payment findInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** PENDING_VERIFY to VERIFIED. Returns the rows changed. */
    int markVerified(@Param("id") long id, @Param("verifiedAt") java.time.Instant verifiedAt);

    /** PENDING_VERIFY to REJECTED with a reason. Returns the rows changed. */
    int markRejected(@Param("id") long id, @Param("reason") String reason);
}

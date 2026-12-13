package com.tongshe.mapper;

import com.tongshe.pojo.entity.Expense;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ExpenseMapper {
    void insert(Expense expense);

    Expense findInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** R-13: the expense row locked FOR UPDATE, scoped to the room; null if absent. Take it before checking status or version. */
    Expense lockInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** Writes the editable fields, the new version and updated_at; the caller holds the row lock. */
    void updateFields(Expense expense);

    void markVoid(@Param("id") long id, @Param("reason") String reason, @Param("updatedAt") java.time.Instant updatedAt);

    /** The highest sequence number among the room's codes starting with {@code prefix} (e.g. {@code E-202612-}); 0 if none.
     * A locking read on purpose: under REPEATABLE READ a plain SELECT would use the transaction's older snapshot and miss
     * rows committed while waiting for the room lock. */
    int maxSequence(@Param("roomId") long roomId, @Param("prefix") String prefix);

    /** ACTIVE expenses of the room recorded against the repair ticket, ordered by id. */
    java.util.List<Expense> findActiveByRepair(@Param("roomId") long roomId, @Param("repairId") long repairId);
}

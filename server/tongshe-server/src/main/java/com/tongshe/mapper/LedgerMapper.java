package com.tongshe.mapper;

import com.tongshe.pojo.entity.ExpenseEvent;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.LedgerExpenseRow;
import com.tongshe.pojo.vo.OverviewVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Read-only ledger queries. Every query is scoped by {@code room_id}; "current" shares are those of the expense's version. */
@Mapper
public interface LedgerMapper {

    /**
     * Filtered ledger rows, ordered by occurredOn then id, newest first. Call after {@code PageHelper.startPage}.
     * {@code tab} is all, toConfirm or unsettled; {@code from}/{@code to} (inclusive) apply to tab all only.
     */
    List<LedgerExpenseRow> findExpenses(@Param("roomId") long roomId, @Param("userId") long userId,
                                        @Param("tab") String tab, @Param("from") LocalDate from,
                                        @Param("to") LocalDate to, @Param("pattern") String pattern,
                                        @Param("includeVoid") boolean includeVoid);

    /** Current shares of the given expenses, in one query. */
    List<ExpenseShare> findCurrentShares(@Param("expenseIds") List<Long> expenseIds);

    /** One row {@code total}, {@code cnt} over the ACTIVE expenses dated within the range. */
    Map<String, Object> monthTotals(@Param("roomId") long roomId, @Param("from") LocalDate from, @Param("to") LocalDate to);

    int countActiveMembers(@Param("roomId") long roomId);

    /** My current shares on ACTIVE expenses, summed per payment status; the range is optional. */
    List<Map<String, Object>> mySharesByPaymentStatus(@Param("roomId") long roomId, @Param("userId") long userId,
                                                      @Param("from") LocalDate from, @Param("to") LocalDate to);

    int countMyToConfirm(@Param("roomId") long roomId, @Param("userId") long userId);

    List<OverviewVO.ToConfirmItem> findToConfirm(@Param("roomId") long roomId, @Param("userId") long userId);

    List<OverviewVO.ToVerifyItem> findToVerify(@Param("roomId") long roomId, @Param("userId") long userId);

    /** The room's latest events, newest first, with actor name and expense title. */
    List<ExpenseEvent> findRecentEvents(@Param("roomId") long roomId, @Param("limit") int limit);
}

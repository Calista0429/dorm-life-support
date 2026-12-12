package com.tongshe.service;

import com.tongshe.common.result.PageResult;
import com.tongshe.pojo.dto.ExpenseQuery;
import com.tongshe.pojo.vo.ExpenseListItemVO;
import com.tongshe.pojo.vo.OverviewVO;
import com.tongshe.pojo.vo.SummaryVO;

import java.time.YearMonth;

/** Read side of the ledger for the current room and user: list, monthly summary, overview. */
public interface LedgerService {

    /** Throws VALIDATION for an unknown tab, a malformed month, page &lt; 1 or pageSize outside 1..50. */
    PageResult<ExpenseListItemVO> list(ExpenseQuery query);

    SummaryVO summary(YearMonth month);

    OverviewVO overview();
}

package com.tongshe.service;

import com.tongshe.pojo.dto.ExpenseUpsertDTO;
import com.tongshe.pojo.vo.ExpenseDetailVO;

/** Expenses of the current room (see {@code RoomContext}) on behalf of the current user. */
public interface ExpenseService {

    /** Creates the expense with its split snapshot (version 1) and a CREATED event. */
    ExpenseDetailVO create(ExpenseUpsertDTO dto);

    /** The expense as seen by the current user; an expense of another room is NOT_FOUND. */
    ExpenseDetailVO detail(long expenseId);
}

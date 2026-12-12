package com.tongshe.service;

import com.tongshe.pojo.dto.ExpenseUpdateDTO;
import com.tongshe.pojo.dto.ExpenseUpsertDTO;
import com.tongshe.pojo.vo.ExpenseDetailVO;

/** Expenses of the current room (see {@code RoomContext}) on behalf of the current user. */
public interface ExpenseService {

    /** Creates the expense with its split snapshot (version 1) and a CREATED event. */
    ExpenseDetailVO create(ExpenseUpsertDTO dto);

    /** R9: my share becomes CONFIRMED; already confirmed is a no-op. Fails with VERSION_CONFLICT on a stale version. */
    ExpenseDetailVO confirm(long expenseId, Integer version);

    /** R9: my PENDING share becomes DISPUTED, with a 1-200 character reason kept in the event. */
    ExpenseDetailVO dispute(long expenseId, Integer version, String reason);

    /**
     * R5-R7: creator-only edit that always bumps the version. A change to amount, participants, split method or payer
     * re-splits and resets confirmations (EXPENSE_LOCKED if a live payment exists); anything else carries the shares
     * forward unchanged.
     */
    ExpenseDetailVO update(long expenseId, ExpenseUpdateDTO dto);

    /** R8: creator-only; cancels pending payments, keeps verified ones. Does not bump the version. */
    ExpenseDetailVO voidExpense(long expenseId, String reason);

    /** The expense as seen by the current user; an expense of another room is NOT_FOUND. */
    ExpenseDetailVO detail(long expenseId);
}

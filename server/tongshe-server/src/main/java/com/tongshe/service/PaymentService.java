package com.tongshe.service;

import com.tongshe.pojo.dto.RecordPaymentDTO;
import com.tongshe.pojo.vo.ExpenseDetailVO;
import com.tongshe.pojo.vo.PaymentVO;

/** Offline payments (money moves outside the app) of the current room, on behalf of the current user. */
public interface PaymentService {

    /** R10: the caller reports having paid their confirmed share to the payer. The amount comes from the share. */
    PaymentVO record(long expenseId, RecordPaymentDTO dto);

    /** R11: the payee confirms the money arrived; the share becomes SETTLED. */
    ExpenseDetailVO verify(long paymentId);

    /** R11: the payee says the money did not arrive; the share goes back to UNPAID. */
    ExpenseDetailVO reject(long paymentId, String reason);
}

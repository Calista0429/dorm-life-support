package com.tongshe.room;

import org.junit.jupiter.api.Test;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MemberBlockersTest extends MemberTestBase {

    @Test
    void blockers_unpaidShare() throws Exception {
        long e = expense(a, a, "100.00", a, b);
        ds.confirm(b, e);
        blockers(a, b).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].expenseId").value(e))
                .andExpect(jsonPath("$.data[0].code").value("E-202612-001"))
                .andExpect(jsonPath("$.data[0].title").value("Test expense"))
                .andExpect(jsonPath("$.data[0].occurredOn").value("2026-12-10"))
                .andExpect(jsonPath("$.data[0].reason").value("UNPAID"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
    }

    @Test
    void blockers_paymentPending() throws Exception {
        long e = expense(a, a, "100.00", a, b);
        ds.confirm(b, e);
        ds.pay(b, e);
        blockers(b, b).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].reason").value("PAYMENT_PENDING"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].reason").value("TO_VERIFY"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
    }

    @Test
    void blockers_payerOwed() throws Exception {
        expense(a, a, "100.00", a, b); // B has not confirmed
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].reason").value("OWED"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
    }

    @Test
    void blockers_recordedOnly() throws Exception {
        long e = expense(a, c, "100.00", b, c);
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].expenseId").value(e))
                .andExpect(jsonPath("$.data[0].reason").value("RECORDED"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
        blockers(a, c).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].reason").value("OWED"))
                .andExpect(jsonPath("$.data[0].amount").value("50.00"));
        blockers(a, b).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].reason").value("UNPAID"));
    }

    @Test
    void blockers_payerAdvancedPendingConfirmDoesNotBlock() throws Exception {
        expense(a, c, "100.00", c);
        blockers(a, c).andExpect(jsonPath("$.data.length()").value(0));
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void blockers_voidedExpenseIgnored() throws Exception {
        long e = expense(a, a, "100.00", a, b);
        ds.voidExpense(a, e);
        blockers(a, b).andExpect(jsonPath("$.data.length()").value(0));
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void blockers_settledAfterVerify_empty() throws Exception {
        long e = expense(a, a, "100.00", a, b);
        ds.confirm(b, e);
        long payment = ds.pay(b, e);
        ds.verify(a, payment);
        blockers(a, b).andExpect(jsonPath("$.data.length()").value(0));
        blockers(a, a).andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void blockers_orderedByDateThenIdThenReason() throws Exception {
        long first = expense(a, a, "100.00", a, b);
        long second = expense(a, a, "40.00", a, b);
        blockers(a, b).andExpect(jsonPath("$.data[0].expenseId").value(second))
                .andExpect(jsonPath("$.data[1].expenseId").value(first));
    }

    @Test
    void blockers_otherMemberAsNonAdmin_403() throws Exception {
        blockers(b, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
        blockers(a, c).andExpect(status().isOk());
    }
}

package com.tongshe.ledger;

import com.tongshe.support.DesignSample;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import({Fixtures.class, DesignSample.class})
class SummaryTest extends IntegrationTest {

    @Autowired
    DesignSample sample;

    @BeforeEach
    void setUp() {
        sample.build();
    }

    ResultActions summary(String query) throws Exception {
        return mvc.perform(sample.getAs(sample.lin, DesignSample.path(sample.room, "/expenses/summary" + query)));
    }

    @Test
    void summary_designSample_matchesFigma() throws Exception {
        summary("?month=2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.month").value("2026-12"))
                .andExpect(jsonPath("$.data.totalAmount").value("1248.60"))
                .andExpect(jsonPath("$.data.expenseCount").value(4))
                .andExpect(jsonPath("$.data.activeMemberCount").value(4))
                .andExpect(jsonPath("$.data.perPerson").value("312.15"))
                .andExpect(jsonPath("$.data.myShare").value("312.15"))
                .andExpect(jsonPath("$.data.mySettled").value("50.00"))
                .andExpect(jsonPath("$.data.myToPay").value("262.15"))
                .andExpect(jsonPath("$.data.myPendingVerify").value("0.00"))
                .andExpect(jsonPath("$.data.outstandingToConfirmCount").value(2))
                .andExpect(jsonPath("$.data.outstandingToPay").value("262.15"))
                .andExpect(jsonPath("$.data.outstandingPendingVerify").value("0.00"));
    }

    @Test
    void summary_invariantHolds_afterPaymentSubmitted() throws Exception {
        sample.confirm(sample.lin, sample.electricity);
        sample.pay(sample.lin, sample.electricity);

        summary("?month=2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.myToPay").value("200.00"))
                .andExpect(jsonPath("$.data.myPendingVerify").value("62.15"))
                .andExpect(jsonPath("$.data.mySettled").value("50.00"))
                .andExpect(jsonPath("$.data.myShare").value("312.15"))
                .andExpect(jsonPath("$.data.outstandingToConfirmCount").value(1))
                .andExpect(jsonPath("$.data.outstandingPendingVerify").value("62.15"));
    }

    @Test
    void summary_excludesVoid() throws Exception {
        sample.voidExpense(sample.zhou, sample.repairs);

        summary("?month=2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalAmount").value("448.60"))
                .andExpect(jsonPath("$.data.expenseCount").value(3))
                .andExpect(jsonPath("$.data.perPerson").value("112.15"))
                .andExpect(jsonPath("$.data.myShare").value("112.15"))
                .andExpect(jsonPath("$.data.myToPay").value("62.15"))
                .andExpect(jsonPath("$.data.outstandingToConfirmCount").value(1))
                .andExpect(jsonPath("$.data.outstandingToPay").value("62.15"));
    }

    @Test
    void summary_defaultMonth_usesRoomTimezone() throws Exception {
        clock.setInstant(Instant.parse("2026-11-30T16:30:00Z")); // 00:30 on Dec 1 in Shanghai
        summary("").andExpect(status().isOk()).andExpect(jsonPath("$.data.month").value("2026-12"));

        clock.setInstant(Instant.parse("2026-11-30T15:30:00Z")); // 23:30 on Nov 30
        summary("").andExpect(status().isOk()).andExpect(jsonPath("$.data.month").value("2026-11"));
    }

    @Test
    void summary_emptyMonth_zeros() throws Exception {
        summary("?month=2026-10").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.month").value("2026-10"))
                .andExpect(jsonPath("$.data.totalAmount").value("0.00"))
                .andExpect(jsonPath("$.data.expenseCount").value(0))
                .andExpect(jsonPath("$.data.perPerson").value("0.00"))
                .andExpect(jsonPath("$.data.myShare").value("0.00"))
                .andExpect(jsonPath("$.data.mySettled").value("0.00"))
                .andExpect(jsonPath("$.data.myToPay").value("0.00"))
                .andExpect(jsonPath("$.data.myPendingVerify").value("0.00"))
                // all-time fields do not depend on the month
                .andExpect(jsonPath("$.data.outstandingToConfirmCount").value(2))
                .andExpect(jsonPath("$.data.outstandingToPay").value("262.15"));
    }

    @Test
    void summary_malformedMonth_400() throws Exception {
        for (String bad : new String[]{"2026-13", "2026-1", "December", "2026-12-01", ""}) {
            summary("?month=" + bad).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        }
    }

    @Test
    void summary_path_isNotCapturedByExpenseId() throws Exception {
        summary("").andExpect(status().isOk()).andExpect(jsonPath("$.data.totalAmount").value("1248.60"));
    }
}

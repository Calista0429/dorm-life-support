package com.tongshe.ledger;

import com.tongshe.support.DesignSample;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.ResultActions;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import({Fixtures.class, DesignSample.class})
class OverviewTest extends IntegrationTest {

    @Autowired
    DesignSample sample;

    @BeforeEach
    void setUp() {
        sample.build();
    }

    ResultActions overview(long user) throws Exception {
        return mvc.perform(sample.getAs(user, DesignSample.path(sample.room, "/overview")));
    }

    @Test
    void overview_toConfirmAndToVerifyAndRecentAndActivity() throws Exception {
        overview(sample.lin).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.month").value("2026-12"))
                .andExpect(jsonPath("$.data.summary.perPerson").value("312.15"))
                .andExpect(jsonPath("$.data.toConfirm.length()").value(2))
                .andExpect(jsonPath("$.data.toConfirm[0].title").value("Repairs"))
                .andExpect(jsonPath("$.data.toConfirm[0].expenseId").value(sample.repairs))
                .andExpect(jsonPath("$.data.toConfirm[0].myShare").value("200.00"))
                .andExpect(jsonPath("$.data.toConfirm[1].title").value("Electricity"))
                .andExpect(jsonPath("$.data.toConfirm[1].myShare").value("62.15"))
                .andExpect(jsonPath("$.data.toVerify.length()").value(0))
                .andExpect(jsonPath("$.data.recentExpenses.length()").value(4))
                .andExpect(jsonPath("$.data.recentExpenses[0].title").value("Water"));

        // Zhou has nothing to verify until Lin pays.
        overview(sample.zhou).andExpect(jsonPath("$.data.toVerify.length()").value(0));
        sample.confirm(sample.lin, sample.electricity);
        long payment = sample.pay(sample.lin, sample.electricity);

        overview(sample.zhou).andExpect(jsonPath("$.data.toVerify.length()").value(1))
                .andExpect(jsonPath("$.data.toVerify[0].paymentId").value(payment))
                .andExpect(jsonPath("$.data.toVerify[0].expenseId").value(sample.electricity))
                .andExpect(jsonPath("$.data.toVerify[0].title").value("Electricity"))
                .andExpect(jsonPath("$.data.toVerify[0].fromName").value("Lin Xiao"))
                .andExpect(jsonPath("$.data.toVerify[0].amount").value("62.15"));
        overview(sample.lin).andExpect(jsonPath("$.data.toVerify.length()").value(0))
                .andExpect(jsonPath("$.data.toConfirm.length()").value(1));

        // Newest event first: the payment just submitted.
        overview(sample.lin)
                .andExpect(jsonPath("$.data.activity[0].type").value("PAYMENT_SUBMITTED"))
                .andExpect(jsonPath("$.data.activity[0].actorName").value("Lin Xiao"))
                .andExpect(jsonPath("$.data.activity[0].expenseId").value(sample.electricity))
                .andExpect(jsonPath("$.data.activity[0].expenseTitle").value("Electricity"))
                .andExpect(jsonPath("$.data.activity[0].payload").isMap())
                .andExpect(jsonPath("$.data.activity[0].createdAt").exists())
                .andExpect(jsonPath("$.data.activity[1].type").value("CONFIRMED"));
    }

    @Test
    void overview_recentMax5_activityMax10_andExcludesVoid() throws Exception {
        for (int i = 0; i < 4; i++) {
            sample.create(sample.lin, sample.lin, "Extra " + i, "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        }
        overview(sample.lin).andExpect(jsonPath("$.data.recentExpenses.length()").value(5))
                .andExpect(jsonPath("$.data.recentExpenses[0].title").value("Extra 3"))
                .andExpect(jsonPath("$.data.activity.length()").value(10))
                .andExpect(jsonPath("$.data.activity[0].expenseTitle").value("Extra 3"));

        sample.voidExpense(sample.lin, jdbc.queryForObject("SELECT id FROM expense WHERE title='Extra 3'", Long.class));
        overview(sample.lin).andExpect(jsonPath("$.data.recentExpenses[0].title").value("Extra 2"))
                .andExpect(jsonPath("$.data.activity[0].type").value("VOIDED"));
    }

    @Test
    void overview_toConfirm_excludesVoidedExpenses() throws Exception {
        sample.voidExpense(sample.zhou, sample.repairs);
        overview(sample.lin).andExpect(jsonPath("$.data.toConfirm.length()").value(1))
                .andExpect(jsonPath("$.data.toConfirm[0].title").value("Electricity"));
    }
}

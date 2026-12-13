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
import java.time.LocalDate;
import java.util.List;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import({Fixtures.class, DesignSample.class})
class LedgerQueryTest extends IntegrationTest {

    @Autowired
    DesignSample sample;

    @BeforeEach
    void setUp() {
        sample.build();
    }

    ResultActions list(long user, String query) throws Exception {
        return mvc.perform(sample.getAs(user, DesignSample.path(sample.room, "/expenses" + query)));
    }

    ResultActions list(String query) throws Exception {
        return list(sample.lin, query);
    }

    /** A November expense by Zhou split over everyone, dated Nov 20; Lin's share stays PENDING. */
    long november() {
        clock.setInstant(Instant.parse("2026-11-20T02:00:00Z"));
        long id = sample.create(sample.zhou, sample.zhou, "November rent", "400.00", "OTHER", LocalDate.of(2026, 11, 20),
                sample.everyone());
        clock.setInstant(IntegrationTest.DEFAULT_NOW);
        return id;
    }

    @Test
    void list_all_monthFilter_orderedByDateDesc() throws Exception {
        november();
        list("?tab=all&month=2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(4))
                .andExpect(jsonPath("$.data.records.length()").value(4))
                .andExpect(jsonPath("$.data.records[0].title").value("Water"))
                .andExpect(jsonPath("$.data.records[1].title").value("Supplies"))
                .andExpect(jsonPath("$.data.records[2].title").value("Repairs"))
                .andExpect(jsonPath("$.data.records[3].title").value("Electricity"));
    }

    @Test
    void list_all_withoutMonth_hasNoMonthFilter_andTabDefaultsToAll() throws Exception {
        november();
        list("").andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(5))
                .andExpect(jsonPath("$.data.records[4].title").value("November rent"));
    }

    @Test
    void list_sameDay_orderedByIdDesc() throws Exception {
        long a = sample.create(sample.lin, sample.lin, "Same day A", "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        long b = sample.create(sample.lin, sample.lin, "Same day B", "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        list("?month=2026-12").andExpect(jsonPath("$.data.records[0].id").value(b))
                .andExpect(jsonPath("$.data.records[1].id").value(a));
    }

    @Test
    void list_itemFields_matchDetailDerivations() throws Exception {
        list("?month=2026-12").andExpect(status().isOk())
                // Electricity (index 3): 2 of 4 confirmed, nobody paid
                .andExpect(jsonPath("$.data.records[3].code").value("E-202612-001"))
                .andExpect(jsonPath("$.data.records[3].category").value("UTILITIES"))
                .andExpect(jsonPath("$.data.records[3].totalAmount").value("248.60"))
                .andExpect(jsonPath("$.data.records[3].payerId").value(sample.zhou))
                .andExpect(jsonPath("$.data.records[3].payerName").value("Zhou Yu"))
                .andExpect(jsonPath("$.data.records[3].occurredOn").value("2026-12-03"))
                .andExpect(jsonPath("$.data.records[3].status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.records[3].myShare").value("62.15"))
                .andExpect(jsonPath("$.data.records[3].myConfirmStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.records[3].myPaymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.data.records[3].confirmedCount").value(2))
                .andExpect(jsonPath("$.data.records[3].participantCount").value(4))
                .andExpect(jsonPath("$.data.records[3].allConfirmed").value(false))
                .andExpect(jsonPath("$.data.records[3].paymentState").value("UNPAID"))
                // Repairs: 3 of 4
                .andExpect(jsonPath("$.data.records[2].confirmedCount").value(3))
                // Water: fully settled; Lin paid Xu and was verified
                .andExpect(jsonPath("$.data.records[0].paymentState").value("SETTLED"))
                .andExpect(jsonPath("$.data.records[0].allConfirmed").value(true))
                .andExpect(jsonPath("$.data.records[0].myPaymentStatus").value("SETTLED"))
                .andExpect(jsonPath("$.data.records[0].myConfirmStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.records[0].myShare").value("24.00"));
    }

    @Test
    void list_paymentState_partial() throws Exception {
        sample.confirm(sample.lin, sample.electricity);
        long payment = sample.pay(sample.lin, sample.electricity);
        sample.verify(sample.zhou, payment);
        list("?month=2026-12").andExpect(jsonPath("$.data.records[3].paymentState").value("PARTIAL"))
                .andExpect(jsonPath("$.data.records[3].myPaymentStatus").value("SETTLED"));
    }

    @Test
    void list_toConfirm_ignoresMonth() throws Exception {
        november();
        list("?tab=toConfirm&month=2026-12").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(3))
                .andExpect(jsonPath("$.data.records[0].title").value("Repairs"))
                .andExpect(jsonPath("$.data.records[1].title").value("Electricity"))
                .andExpect(jsonPath("$.data.records[2].title").value("November rent"));
    }

    @Test
    void list_toConfirm_includesDisputed_excludesConfirmed() throws Exception {
        sample.dispute(sample.lin, sample.electricity);
        sample.confirm(sample.lin, sample.repairs);
        list("?tab=toConfirm").andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].title").value("Electricity"))
                .andExpect(jsonPath("$.data.records[0].myConfirmStatus").value("DISPUTED"));
    }

    @Test
    void list_unsettled_anyShareOutstanding() throws Exception {
        november();
        list("?tab=unsettled&month=2026-10").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(3))
                .andExpect(jsonPath("$.data.records[0].title").value("Repairs"))
                .andExpect(jsonPath("$.data.records[1].title").value("Electricity"))
                .andExpect(jsonPath("$.data.records[2].title").value("November rent"));
    }

    @Test
    void list_unsettled_excludesVoid() throws Exception {
        sample.voidExpense(sample.zhou, sample.repairs);
        list("?tab=unsettled").andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].title").value("Electricity"));
    }

    @Test
    void list_search_byTitleSubstring() throws Exception {
        list("?q=ater").andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.records[0].title").value("Water"));
        list("?q=WATER").andExpect(jsonPath("$.data.total").value(1));
        list("?q=nothing-like-this").andExpect(jsonPath("$.data.total").value(0));
    }

    @Test
    void list_search_escapesLikeWildcards() throws Exception {
        sample.create(sample.lin, sample.lin, "50% off", "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        sample.create(sample.lin, sample.lin, "a_b", "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        list("?q=%").andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.records[0].title").value("50% off"));
        list("?q=_").andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.records[0].title").value("a_b"));
        list("?q=a_b").andExpect(jsonPath("$.data.total").value(1));
    }

    @Test
    void list_includeVoidFalse_hidesVoid() throws Exception {
        sample.voidExpense(sample.zhou, sample.repairs);
        list("").andExpect(jsonPath("$.data.total").value(3));
        list("?includeVoid=false").andExpect(jsonPath("$.data.total").value(3));
        list("?includeVoid=true").andExpect(jsonPath("$.data.total").value(4))
                .andExpect(jsonPath("$.data.records[2].status").value("VOID"));
    }

    @Test
    void list_pagination_pageSize10() throws Exception {
        for (int i = 0; i < 8; i++) {
            sample.create(sample.lin, sample.lin, "Extra " + i, "10.00", "OTHER", LocalDate.of(2026, 12, 10), sample.everyone());
        }
        list("").andExpect(jsonPath("$.data.total").value(12)).andExpect(jsonPath("$.data.records.length()").value(10));
        list("?page=2").andExpect(jsonPath("$.data.total").value(12)).andExpect(jsonPath("$.data.records.length()").value(2))
                .andExpect(jsonPath("$.data.records[1].title").value("Electricity"));
        list("?page=2&pageSize=5").andExpect(jsonPath("$.data.records.length()").value(5));
        list("?page=9").andExpect(jsonPath("$.data.records.length()").value(0)).andExpect(jsonPath("$.data.total").value(12));
    }

    @Test
    void list_invalidParams_400() throws Exception {
        for (String bad : new String[]{"?page=0", "?page=-1", "?pageSize=0", "?pageSize=51", "?tab=bogus", "?month=2026-13",
                "?page=abc", "?includeVoid=maybe"}) {
            list(bad).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        }
        list("?pageSize=50").andExpect(status().isOk());
        list("?pageSize=1").andExpect(status().isOk()).andExpect(jsonPath("$.data.records.length()").value(1));
    }

    @Test
    void list_myShareNullWhenNotParticipant() throws Exception {
        sample.create(sample.zhou, sample.zhou, "Without Lin", "30.00", "OTHER", LocalDate.of(2026, 12, 10),
                List.of(sample.zhou, sample.chen, sample.xu));
        list("?month=2026-12").andExpect(jsonPath("$.data.records[0].title").value("Without Lin"))
                .andExpect(jsonPath("$.data.records[0].myShare").doesNotExist())
                .andExpect(jsonPath("$.data.records[0].myConfirmStatus").doesNotExist())
                .andExpect(jsonPath("$.data.records[0].myPaymentStatus").doesNotExist())
                .andExpect(jsonPath("$.data.records[0].participantCount").value(3))
                .andExpect(jsonPath("$.data.records[1].myShare").value("24.00"));
    }

    @Test
    void list_usesCurrentSharesOnly_afterEdit() throws Exception {
        // Edit Electricity to version 2 with Xu dropped: the old version's four shares must not be counted.
        String body = json.writeValueAsString(java.util.Map.of("version", 1, "title", "Electricity", "amount", "100.00",
                "category", "UTILITIES", "payerId", sample.zhou, "occurredOn", "2026-12-03", "splitMethod", "EQUAL",
                "participants", List.of(java.util.Map.of("userId", sample.lin), java.util.Map.of("userId", sample.zhou),
                        java.util.Map.of("userId", sample.chen)),
                "items", List.of()));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .put(DesignSample.path(sample.room, "/expenses/" + sample.electricity))
                        .header("Authorization", "Bearer " + fx.tokenFor(sample.zhou))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        list("?q=Electricity").andExpect(jsonPath("$.data.records[0].participantCount").value(3))
                .andExpect(jsonPath("$.data.records[0].myShare").value("33.34"))
                .andExpect(jsonPath("$.data.records[0].totalAmount").value("100.00"));
        mvc.perform(sample.getAs(sample.lin, DesignSample.path(sample.room, "/expenses/summary?month=2026-12")))
                .andExpect(jsonPath("$.data.myShare").value("283.34")); // 33.34 + 200.00 + 26.00 + 24.00
    }

    @Test
    void list_otherRoomNeverAppears() throws Exception {
        long other = fxOtherRoomWithExpense();
        list("").andExpect(jsonPath("$.data.total").value(4));
        mvc.perform(sample.getAs(sample.lin, DesignSample.path(sample.room, "/expenses/summary?month=2026-12")))
                .andExpect(jsonPath("$.data.totalAmount").value("1248.60"))
                .andExpect(jsonPath("$.data.expenseCount").value(4))
                .andExpect(jsonPath("$.data.outstandingToConfirmCount").value(2));
        mvc.perform(sample.getAs(sample.lin, DesignSample.path(sample.room, "/overview")))
                .andExpect(jsonPath("$.data.toConfirm.length()").value(2))
                .andExpect(jsonPath("$.data.recentExpenses.length()").value(4))
                .andExpect(jsonPath("$.data.activity[*].expenseTitle").value(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.hasItem("Elsewhere"))));
        // and the other room sees only its own
        mvc.perform(sample.getAs(sample.lin, DesignSample.path(other, "/expenses")))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].title").value("Elsewhere"));
    }

    @Autowired
    Fixtures fx;

    @Autowired
    tools.jackson.databind.ObjectMapper json;

    /** Lin is also in a second room, where Zhou's expense leaves Lin a pending share. */
    long fxOtherRoomWithExpense() {
        long other = fx.room();
        fx.member(other, sample.lin, com.tongshe.pojo.enums.Role.MEMBER);
        fx.member(other, sample.zhou, com.tongshe.pojo.enums.Role.ADMIN);
        createIn(other, "Elsewhere");
        return other;
    }

    private long createIn(long other, String title) {
        long previous = sample.room;
        sample.room = other;
        try {
            return sample.create(sample.zhou, sample.zhou, title, "99.00", "OTHER", LocalDate.of(2026, 12, 10),
                    List.of(sample.lin, sample.zhou));
        } finally {
            sample.room = previous;
        }
    }
}

package com.tongshe.expense;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class ShareConfirmTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    long room;
    long lin;
    long zhou;
    long chen;
    long outsider;
    long expense;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        chen = fx.user("Chen", "chen");
        outsider = fx.user("Outsider", "out");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        fx.member(room, outsider, Role.MEMBER);
        expense = fx.expense(room, lin, lin, "90.00", List.of(lin, zhou, chen));
    }

    ResultActions act(long user, String action, String body) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/" + action)
                .header("Authorization", "Bearer " + fx.tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    ResultActions confirm(long user, Integer version) throws Exception {
        return act(user, "confirm", version == null ? "{}" : "{\"version\":" + version + "}");
    }

    ResultActions dispute(long user, Integer version, String reason) throws Exception {
        String r = reason == null ? "" : ",\"reason\":\"" + reason + "\"";
        return act(user, "dispute", "{" + (version == null ? "" : "\"version\":" + version) + r + "}");
    }

    int events(String type) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM expense_event WHERE expense_id=? AND type=?", Integer.class,
                expense, type);
    }

    String shareStatus(long user) {
        return jdbc.queryForObject("SELECT confirm_status FROM expense_share WHERE expense_id=? AND user_id=?",
                String.class, expense, user);
    }

    @Test
    void confirm_pendingShare_becomesConfirmed_eventRecorded() throws Exception {
        confirm(zhou, 1).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.confirmedCount").value(2))
                .andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.permissions.canConfirm").value(false));
        assertThat(shareStatus(zhou)).isEqualTo("CONFIRMED");
        assertThat(events("CONFIRMED")).isEqualTo(1);
    }

    @Test
    void confirm_withStaleVersion_returns409() throws Exception {
        jdbc.update("UPDATE expense SET version=version+1 WHERE id=?", expense);
        confirm(zhou, 1).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"))
                .andExpect(jsonPath("$.msg").value("This expense was updated. Review the new amounts before confirming."));
        assertThat(shareStatus(zhou)).isEqualTo("PENDING");
        assertThat(events("CONFIRMED")).isZero();
    }

    @Test
    void confirm_notParticipant_403ForbiddenAction() throws Exception {
        confirm(outsider, 1).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void confirm_highVersion_matches() throws Exception {
        jdbc.update("UPDATE expense SET version=200 WHERE id=?", expense);
        jdbc.update("UPDATE expense_share SET expense_version=200 WHERE expense_id=?", expense);
        confirm(zhou, 200).andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(200));
        assertThat(shareStatus(zhou)).isEqualTo("CONFIRMED");
    }

    @Test
    void confirm_unknownExpense_404() throws Exception {
        mvc.perform(post("/api/rooms/" + room + "/expenses/999999/confirm")
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
    }

    @Test
    void confirm_missingVersion_400() throws Exception {
        confirm(zhou, null).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void confirm_alreadyConfirmed_isNoOp() throws Exception {
        confirm(lin, 1).andExpect(status().isOk()).andExpect(jsonPath("$.data.confirmedCount").value(1));
        assertThat(events("CONFIRMED")).isZero();
    }

    @Test
    void dispute_pending_becomesDisputed_reasonInEventPayload() throws Exception {
        dispute(zhou, 1, "  Wrong amount  ").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + zhou + ")].confirmStatus").value("DISPUTED"))
                .andExpect(jsonPath("$.data.permissions.canDispute").value(false))
                .andExpect(jsonPath("$.data.permissions.canConfirm").value(true));
        assertThat(shareStatus(zhou)).isEqualTo("DISPUTED");
        String payload = jdbc.queryForObject(
                "SELECT payload FROM expense_event WHERE expense_id=? AND type='DISPUTED'", String.class, expense);
        assertThat(payload).contains("\"reason\"").contains("Wrong amount").doesNotContain("  Wrong");
    }

    @Test
    void dispute_emptyReason_400() throws Exception {
        dispute(zhou, 1, "   ").andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        dispute(zhou, 1, null).andExpect(status().isBadRequest());
        dispute(zhou, 1, "x".repeat(201)).andExpect(status().isBadRequest());
        assertThat(shareStatus(zhou)).isEqualTo("PENDING");
    }

    @Test
    void dispute_alreadyConfirmedOrDisputed_409InvalidState() throws Exception {
        dispute(lin, 1, "no").andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        dispute(zhou, 1, "first").andExpect(status().isOk());
        dispute(zhou, 1, "again").andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        assertThat(events("DISPUTED")).isEqualTo(1);
    }

    @Test
    void dispute_staleVersion_409VersionConflict() throws Exception {
        jdbc.update("UPDATE expense SET version=version+1 WHERE id=?", expense);
        dispute(zhou, 1, "x").andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"));
    }

    @Test
    void confirm_afterDispute_allowed() throws Exception {
        dispute(zhou, 1, "Wrong amount").andExpect(status().isOk());
        confirm(zhou, 1).andExpect(status().isOk());
        assertThat(shareStatus(zhou)).isEqualTo("CONFIRMED");
        assertThat(events("CONFIRMED")).isEqualTo(1);
    }

    @Test
    void allConfirmed_trueWhenEveryShareConfirmed() throws Exception {
        confirm(zhou, 1).andExpect(jsonPath("$.data.allConfirmed").value(false));
        confirm(chen, 1).andExpect(jsonPath("$.data.allConfirmed").value(true));
    }

    @Test
    void confirm_voidExpense_409InvalidState() throws Exception {
        jdbc.update("UPDATE expense SET status='VOID' WHERE id=?", expense);
        confirm(zhou, 1).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        dispute(zhou, 1, "x").andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }
}

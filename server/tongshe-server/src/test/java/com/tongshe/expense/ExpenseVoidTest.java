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
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class ExpenseVoidTest extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    ObjectMapper json;

    long room;
    long lin;
    long zhou;
    long chen;
    long expense;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        chen = fx.user("Chen", "chen");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        expense = fx.expense(room, lin, lin, "90.00", List.of(lin, zhou, chen));
    }

    ResultActions voidIt(long user, String body) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/void")
                .header("Authorization", "Bearer " + fx.tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    long payment(long shareUser, String status, String sharePaymentStatus) {
        long shareId = jdbc.queryForObject("SELECT id FROM expense_share WHERE expense_id=? AND user_id=? AND expense_version=1",
                Long.class, expense, shareUser);
        jdbc.update("INSERT INTO payment (room_id, expense_id, share_id, payer_user_id, payee_user_id, amount, paid_at, "
                + "method, status, created_at) VALUES (?,?,?,?,?,30.00,NOW(3),'WECHAT',?,NOW(3))",
                room, expense, shareId, shareUser, lin, status);
        jdbc.update("UPDATE expense_share SET payment_status=? WHERE id=?", sharePaymentStatus, shareId);
        return jdbc.queryForObject("SELECT MAX(id) FROM payment", Long.class);
    }

    String sharePayment(long user) {
        return jdbc.queryForObject("SELECT payment_status FROM expense_share WHERE expense_id=? AND user_id=?",
                String.class, expense, user);
    }

    String paymentStatus(long id) {
        return jdbc.queryForObject("SELECT status FROM payment WHERE id=?", String.class, id);
    }

    @Test
    void void_byCreator_withReason_hidesFromDefaultList() throws Exception {
        voidIt(lin, "{\"reason\":\"  Entered twice  \"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("VOID"))
                .andExpect(jsonPath("$.data.voidReason").value("Entered twice"))
                .andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.permissions.canVoid").value(false))
                .andExpect(jsonPath("$.data.permissions.canEdit").value(false));
        assertThat(jdbc.queryForObject("SELECT status FROM expense WHERE id=?", String.class, expense)).isEqualTo("VOID");
    }

    @Test
    void void_cancelsPendingPayments_keepsVerified() throws Exception {
        long pending = payment(zhou, "PENDING_VERIFY", "PENDING_VERIFY");
        long verified = payment(chen, "VERIFIED", "SETTLED");
        voidIt(lin, "{\"reason\":\"Wrong bill\"}").andExpect(status().isOk());
        assertThat(paymentStatus(pending)).isEqualTo("CANCELLED");
        assertThat(sharePayment(zhou)).isEqualTo("UNPAID");
        assertThat(paymentStatus(verified)).isEqualTo("VERIFIED");
        assertThat(sharePayment(chen)).isEqualTo("SETTLED");
        String payload = jdbc.queryForObject(
                "SELECT payload FROM expense_event WHERE expense_id=? AND type='VOIDED'", String.class, expense);
        assertThat(json.readTree(payload).get("reason").asString()).isEqualTo("Wrong bill");
        assertThat(json.readTree(payload).get("cancelledPayments").asInt()).isEqualTo(1);
    }

    @Test
    void void_emptyReason_400() throws Exception {
        voidIt(lin, "{\"reason\":\"   \"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        voidIt(lin, "{}").andExpect(status().isBadRequest());
        voidIt(lin, "{\"reason\":\"" + "x".repeat(201) + "\"}").andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT status FROM expense WHERE id=?", String.class, expense)).isEqualTo("ACTIVE");
    }

    @Test
    void void_byNonCreator_403() throws Exception {
        voidIt(zhou, "{\"reason\":\"Nope\"}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
        assertThat(jdbc.queryForObject("SELECT status FROM expense WHERE id=?", String.class, expense)).isEqualTo("ACTIVE");
    }

    @Test
    void void_alreadyVoid_409InvalidState() throws Exception {
        voidIt(lin, "{\"reason\":\"First\"}").andExpect(status().isOk());
        voidIt(lin, "{\"reason\":\"Second\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        assertThat(jdbc.queryForObject("SELECT void_reason FROM expense WHERE id=?", String.class, expense)).isEqualTo("First");
    }

    @Test
    void void_unknownExpense_404() throws Exception {
        mvc.perform(post("/api/rooms/" + room + "/expenses/999999/void")
                        .header("Authorization", "Bearer " + fx.tokenFor(lin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"x\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void void_thenConfirm_409InvalidState() throws Exception {
        voidIt(lin, "{\"reason\":\"Mistake\"}").andExpect(status().isOk());
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/confirm")
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }
}

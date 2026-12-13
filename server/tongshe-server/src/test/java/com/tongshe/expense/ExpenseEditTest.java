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

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class ExpenseEditTest extends IntegrationTest {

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

    /** The body of an unchanged edit of the fixture expense (version 1); overrides replace single fields. */
    Map<String, Object> body(Map<String, Object> overrides) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("version", 1);
        b.put("title", "Test expense");
        b.put("amount", "90.00");
        b.put("category", "UTILITIES");
        b.put("payerId", lin);
        b.put("occurredOn", LocalDate.of(2026, 12, 10).toString());
        b.put("splitMethod", "EQUAL");
        b.put("participants", List.of(Map.of("userId", lin), Map.of("userId", zhou), Map.of("userId", chen)));
        b.put("items", List.of()); // PUT replaces the item list, so it is required
        b.putAll(overrides);
        return b;
    }

    ResultActions edit(long user, Map<String, Object> body) throws Exception {
        return mvc.perform(put("/api/rooms/" + room + "/expenses/" + expense)
                .header("Authorization", "Bearer " + fx.tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    void confirmAs(long user, int version) throws Exception {
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/confirm")
                        .header("Authorization", "Bearer " + fx.tokenFor(user))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":" + version + "}"))
                .andExpect(status().isOk());
    }

    long currentShareId(long user) {
        return jdbc.queryForObject("SELECT s.id FROM expense_share s JOIN expense e ON e.id=s.expense_id "
                + "AND e.version=s.expense_version WHERE e.id=? AND s.user_id=?", Long.class, expense, user);
    }

    long payment(long shareUser, String status) {
        long shareId = currentShareId(shareUser);
        jdbc.update("INSERT INTO payment (room_id, expense_id, share_id, payer_user_id, payee_user_id, amount, paid_at, "
                + "method, status, created_at) VALUES (?,?,?,?,?,30.00,NOW(3),'WECHAT',?,NOW(3))",
                room, expense, shareId, shareUser, lin, status);
        return jdbc.queryForObject("SELECT MAX(id) FROM payment", Long.class);
    }

    String shareState(int version, long user, String column) {
        return jdbc.queryForObject("SELECT " + column + " FROM expense_share WHERE expense_id=? AND expense_version=? "
                + "AND user_id=?", String.class, expense, version, user);
    }

    int shareRows(int version) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM expense_share WHERE expense_id=? AND expense_version=?",
                Integer.class, expense, version);
    }

    @Test
    void edit_amount_bumpsVersion_resplits_resetsConfirmations() throws Exception {
        confirmAs(zhou, 1);
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.totalAmount").value("120.00"))
                .andExpect(jsonPath("$.data.confirmedCount").value(1))
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + zhou + ")].amount").value("40.00"));
        assertThat(shareState(2, lin, "confirm_status")).isEqualTo("CONFIRMED");
        assertThat(shareState(2, zhou, "confirm_status")).isEqualTo("PENDING");
        assertThat(shareState(2, chen, "confirm_status")).isEqualTo("PENDING");
        assertThat(shareState(2, lin, "payment_status")).isEqualTo("ADVANCED");
        assertThat(shareState(2, zhou, "payment_status")).isEqualTo("UNPAID");
        // old rows untouched
        assertThat(shareRows(1)).isEqualTo(3);
        assertThat(shareState(1, zhou, "confirm_status")).isEqualTo("CONFIRMED");
        assertThat(shareState(1, zhou, "amount")).isEqualTo("30.00");
    }

    @Test
    void edit_titleOnly_keepsConfirmations_bumpsVersion() throws Exception {
        confirmAs(zhou, 1);
        String code = jdbc.queryForObject("SELECT code FROM expense WHERE id=?", String.class, expense);
        edit(lin, body(Map.of("title", "Electricity", "note", "  Nov bill "))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.title").value("Electricity"))
                .andExpect(jsonPath("$.data.note").value("Nov bill"))
                .andExpect(jsonPath("$.data.code").value(code))
                .andExpect(jsonPath("$.data.confirmedCount").value(2));
        assertThat(shareState(2, zhou, "confirm_status")).isEqualTo("CONFIRMED");
        assertThat(shareState(2, chen, "confirm_status")).isEqualTo("PENDING");
        assertThat(shareRows(1)).isEqualTo(3);
        assertThat(shareRows(2)).isEqualTo(3);
    }

    @Test
    void edit_identicalReconfirmValues_carriesForward() throws Exception {
        confirmAs(zhou, 1);
        // same participants in another order, same amount written with the same scale
        edit(lin, body(Map.of("participants",
                List.of(Map.of("userId", chen), Map.of("userId", zhou), Map.of("userId", lin)))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.confirmedCount").value(2));
        assertThat(shareState(2, zhou, "confirm_status")).isEqualTo("CONFIRMED");
    }

    @Test
    void edit_occurredOnToOtherMonth_keepsCode() throws Exception {
        String code = jdbc.queryForObject("SELECT code FROM expense WHERE id=?", String.class, expense);
        edit(lin, body(Map.of("occurredOn", "2026-11-15"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.occurredOn").value("2026-11-15"))
                .andExpect(jsonPath("$.data.code").value(code));
    }

    @Test
    void edit_occurredOnInFuture_400() throws Exception {
        edit(lin, body(Map.of("occurredOn", "2026-12-11"))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void edit_payer_resplits_movesAdvanced() throws Exception {
        edit(lin, body(Map.of("payerId", zhou))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.payer.id").value((int) zhou));
        assertThat(shareState(2, zhou, "payment_status")).isEqualTo("ADVANCED");
        assertThat(shareState(2, lin, "payment_status")).isEqualTo("UNPAID");
        assertThat(shareState(2, lin, "confirm_status")).isEqualTo("CONFIRMED");
        assertThat(shareState(2, zhou, "confirm_status")).isEqualTo("PENDING");
    }

    @Test
    void edit_participants_resplits() throws Exception {
        edit(lin, body(Map.of("participants", List.of(Map.of("userId", lin), Map.of("userId", zhou)))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.shares.length()").value(2));
        assertThat(shareRows(2)).isEqualTo(2);
        assertThat(shareState(2, lin, "amount")).isEqualTo("45.00");
    }

    @Test
    void edit_customAmounts_resplits() throws Exception {
        edit(lin, body(Map.of("splitMethod", "CUSTOM", "participants", List.of(
                Map.of("userId", lin, "amount", "50.00"), Map.of("userId", zhou, "amount", "25.00"),
                Map.of("userId", chen, "amount", "15.00")))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(2));
        assertThat(shareState(2, zhou, "amount")).isEqualTo("25.00");
        assertThat(shareState(2, zhou, "confirm_status")).isEqualTo("PENDING");
    }

    @Test
    void edit_amountWithLivePayment_409ExpenseLocked() throws Exception {
        payment(zhou, "PENDING_VERIFY");
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("EXPENSE_LOCKED"))
                .andExpect(jsonPath("$.msg").value("A payment has been recorded, so amounts and participants can't change. Void and re-register instead."));
        assertThat(jdbc.queryForObject("SELECT version FROM expense WHERE id=?", Integer.class, expense)).isEqualTo(1);
        edit(lin, body(Map.of("payerId", zhou))).andExpect(status().isConflict());
        edit(lin, body(Map.of("splitMethod", "CUSTOM", "participants", List.of(
                Map.of("userId", lin, "amount", "30.00"), Map.of("userId", zhou, "amount", "30.00"),
                Map.of("userId", chen, "amount", "30.00"))))).andExpect(status().isConflict());
    }

    @Test
    void edit_amountWithVerifiedPayment_409ExpenseLocked() throws Exception {
        payment(zhou, "VERIFIED");
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("EXPENSE_LOCKED"));
    }

    @Test
    void edit_titleOnly_withLivePayment_allowed() throws Exception {
        payment(zhou, "VERIFIED");
        edit(lin, body(Map.of("title", "Renamed"))).andExpect(status().isOk());
        // an unchanged resend of the locked values is not a change either
        edit(lin, body(Map.of("version", 2, "note", "x"))).andExpect(status().isOk());
    }

    @Test
    void edit_titleOnly_withPendingPayment_paymentStaysAttached() throws Exception {
        long paymentId = payment(zhou, "PENDING_VERIFY");
        jdbc.update("UPDATE expense_share SET payment_status='PENDING_VERIFY' WHERE id=?", currentShareId(zhou));
        edit(lin, body(Map.of("title", "Renamed"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + zhou + ")].activePayment.id").value((int) paymentId))
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + zhou + ")].paymentStatus").value("PENDING_VERIFY"));
        assertThat(jdbc.queryForObject("SELECT share_id FROM payment WHERE id=?", Long.class, paymentId))
                .isEqualTo(currentShareId(zhou));
    }

    @Test
    void edit_amountAfterRejectedPayment_allowed() throws Exception {
        long paymentId = payment(zhou, "REJECTED");
        long oldShare = currentShareId(zhou);
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(2));
        // history stays on the old rows
        assertThat(jdbc.queryForObject("SELECT share_id FROM payment WHERE id=?", Long.class, paymentId)).isEqualTo(oldShare);
    }

    @Test
    void edit_staleVersion_409VersionConflict() throws Exception {
        edit(lin, body(Map.of("title", "A"))).andExpect(status().isOk());
        edit(lin, body(Map.of("title", "B"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"));
    }

    @Test
    void edit_byNonCreator_403() throws Exception {
        edit(zhou, body(Map.of("title", "Mine"))).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void edit_voidExpense_409InvalidState() throws Exception {
        jdbc.update("UPDATE expense SET status='VOID' WHERE id=?", expense);
        edit(lin, body(Map.of("title", "A"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void edit_unknownExpense_404() throws Exception {
        mvc.perform(put("/api/rooms/" + room + "/expenses/999999")
                        .header("Authorization", "Bearer " + fx.tokenFor(lin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body(Map.of()))))
                .andExpect(status().isNotFound());
    }

    @Test
    void edit_invalidBody_400_andNothingChanges() throws Exception {
        edit(lin, body(Map.of("title", "  "))).andExpect(status().isBadRequest());
        edit(lin, body(Map.of("amount", "1e3"))).andExpect(status().isBadRequest());
        Map<String, Object> noVersion = body(Map.of());
        noVersion.remove("version");
        edit(lin, noVersion).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        assertThat(jdbc.queryForObject("SELECT version FROM expense WHERE id=?", Integer.class, expense)).isEqualTo(1);
    }

    @Test
    void edit_participantNotActiveMember_400() throws Exception {
        long outsider = fx.user("Outsider", "out");
        edit(lin, body(Map.of("participants", List.of(Map.of("userId", lin), Map.of("userId", outsider)))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void edit_recordsUpdatedEventWithVersion() throws Exception {
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isOk());
        edit(lin, body(Map.of("version", 2, "title", "Renamed", "amount", "120.00"))).andExpect(status().isOk());
        List<String> payloads = jdbc.queryForList(
                "SELECT payload FROM expense_event WHERE expense_id=? AND type='UPDATED' ORDER BY id", String.class, expense);
        assertThat(payloads).hasSize(2);
        assertThat(json.readTree(payloads.get(0)).get("version").asInt()).isEqualTo(2);
        assertThat(json.readTree(payloads.get(0)).get("reconfirm").asBoolean()).isTrue();
        assertThat(json.readTree(payloads.get(1)).get("version").asInt()).isEqualTo(3);
        assertThat(json.readTree(payloads.get(1)).get("reconfirm").asBoolean()).isFalse();
    }

    @Test
    void edit_amountAndPayerChange_payloadKeepsOldSnapshotInTheLog() throws Exception {
        edit(lin, body(Map.of("amount", "120.00", "payerId", zhou))).andExpect(status().isOk());
        var p = json.readTree(jdbc.queryForObject(
                "SELECT payload FROM expense_event WHERE expense_id=? AND type='UPDATED'", String.class, expense));
        assertThat(p.get("version").asInt()).isEqualTo(2);
        assertThat(p.get("reconfirm").asBoolean()).isTrue();
        assertThat(p.get("fromAmount").asText()).isEqualTo("90.00");
        assertThat(p.get("toAmount").asText()).isEqualTo("120.00");
        assertThat(p.get("fromPayerName").asText()).isEqualTo("Lin Xiao");
        assertThat(p.get("toPayerName").asText()).isEqualTo("Zhou");
    }

    @Test
    void edit_onlyAmountChanges_payloadHasNoPayerFields_andNonReconfirmEditHasNeither() throws Exception {
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isOk());
        edit(lin, body(Map.of("version", 2, "title", "Renamed", "amount", "120.00"))).andExpect(status().isOk());
        List<String> payloads = jdbc.queryForList(
                "SELECT payload FROM expense_event WHERE expense_id=? AND type='UPDATED' ORDER BY id", String.class, expense);
        var first = json.readTree(payloads.get(0));
        assertThat(first.get("fromAmount").asText()).isEqualTo("90.00");
        assertThat(first.has("fromPayerName")).isFalse();
        var second = json.readTree(payloads.get(1));
        assertThat(second.has("fromAmount")).isFalse();
        assertThat(second.has("fromPayerName")).isFalse();
    }

    @Test
    void edit_staleConfirmAfterEdit_409() throws Exception {
        edit(lin, body(Map.of("amount", "120.00"))).andExpect(status().isOk());
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/confirm")
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"));
    }
}

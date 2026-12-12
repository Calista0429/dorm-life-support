package com.tongshe.payment;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class PaymentFlowTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    long room;
    long lin;
    long zhou;
    long chen;
    long outsider;
    long expense;

    @BeforeEach
    void setUp() throws Exception {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou Yu", "zhou");
        chen = fx.user("Chen Hao", "chen");
        outsider = fx.user("Outsider", "out");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        fx.member(room, outsider, Role.MEMBER);
        // Zhou Yu registers and pays: 186.45 / 3 = 62.15 each.
        expense = fx.expense(room, zhou, zhou, "186.45", List.of(lin, zhou, chen));
    }

    String paidAt() {
        return clock.instant().minus(Duration.ofHours(1)).toString();
    }

    String body(Object version, Object ack, String method, String paidAt) {
        StringBuilder sb = new StringBuilder("{");
        if (version != null) sb.append("\"version\":").append(version).append(',');
        if (ack != null) sb.append("\"acknowledged\":").append(ack).append(',');
        if (method != null) sb.append("\"method\":\"").append(method).append("\",");
        if (paidAt != null) sb.append("\"paidAt\":\"").append(paidAt).append("\",");
        sb.setLength(sb.length() - 1);
        return sb.append('}').toString();
    }

    String okBody() {
        return body(1, true, "WECHAT", paidAt());
    }

    MockHttpServletRequestBuilder req(String path, long user, String key, String content) {
        MockHttpServletRequestBuilder b = post(path)
                .header("Authorization", "Bearer " + fx.tokenFor(user))
                .contentType(MediaType.APPLICATION_JSON).content(content);
        return key == null ? b : b.header("Idempotency-Key", key);
    }

    ResultActions confirm(long user) throws Exception {
        return mvc.perform(req("/api/rooms/" + room + "/expenses/" + expense + "/confirm", user, null, "{\"version\":1}"));
    }

    ResultActions record(long user, String key, String content) throws Exception {
        return mvc.perform(req("/api/rooms/" + room + "/expenses/" + expense + "/payments", user, key, content));
    }

    ResultActions record(long user) throws Exception {
        return record(user, UUID.randomUUID().toString(), okBody());
    }

    ResultActions verify(long user, long paymentId, String key) throws Exception {
        return mvc.perform(req("/api/rooms/" + room + "/payments/" + paymentId + "/verify", user, key, ""));
    }

    ResultActions reject(long user, long paymentId, String reason) throws Exception {
        return mvc.perform(req("/api/rooms/" + room + "/payments/" + paymentId + "/reject", user, null,
                reason == null ? "{}" : "{\"reason\":\"" + reason + "\"}"));
    }

    int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }

    String shareStatus(long user) {
        return jdbc.queryForObject("SELECT payment_status FROM expense_share WHERE expense_id=? AND user_id=?",
                String.class, expense, user);
    }

    long paymentId() {
        return jdbc.queryForObject("SELECT id FROM payment ORDER BY id DESC LIMIT 1", Long.class);
    }

    int events(String type) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM expense_event WHERE expense_id=? AND type=?", Integer.class,
                expense, type);
    }

    long submitted(long user) throws Exception {
        confirm(user).andExpect(status().isOk());
        record(user).andExpect(status().isOk());
        return paymentId();
    }

    @Test
    void record_confirmedShare_createsPendingPayment_amountFromShare() throws Exception {
        confirm(lin).andExpect(status().isOk());

        // Any amount the client sends is ignored.
        String content = okBody().replaceFirst("\\{", "{\"amount\":\"0.01\",");
        record(lin, UUID.randomUUID().toString(), content).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value("62.15"))
                .andExpect(jsonPath("$.data.payeeName").value("Zhou Yu"))
                .andExpect(jsonPath("$.data.method").value("WECHAT"))
                .andExpect(jsonPath("$.data.status").value("PENDING_VERIFY"));

        assertThat(count("payment")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT payee_user_id FROM payment", Long.class)).isEqualTo(zhou);
        assertThat(jdbc.queryForObject("SELECT payer_user_id FROM payment", Long.class)).isEqualTo(lin);
        assertThat(shareStatus(lin)).isEqualTo("PENDING_VERIFY");
        assertThat(events("PAYMENT_SUBMITTED")).isEqualTo(1);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/rooms/" + room + "/expenses/" + expense)
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou)))
                .andExpect(jsonPath("$.data.permissions.verifiablePaymentIds.length()").value(1));
    }

    @Test
    void record_withReceipt_exposesAttachmentIdToPayeeInDetail() throws Exception {
        confirm(lin).andExpect(status().isOk());
        jdbc.update("INSERT INTO attachment (room_id, object_key, file_name, content_type, size, uploaded_by, created_at)"
                + " VALUES (?, 'rcpt', 'receipt.jpg', 'image/jpeg', 5, ?, NOW(3))", room, lin);
        long receipt = jdbc.queryForObject("SELECT id FROM attachment WHERE object_key='rcpt'", Long.class);
        record(lin, UUID.randomUUID().toString(), okBody().replaceFirst("\\{", "{\"attachmentId\":" + receipt + ","))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attachmentId").value(receipt));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/rooms/" + room + "/expenses/" + expense)
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou)))
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + lin + ")].activePayment.attachmentId")
                        .value(org.hamcrest.Matchers.contains((int) receipt)));
    }

    @Test
    void record_withoutReceipt_attachmentIdIsNull() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin).andExpect(status().isOk()).andExpect(jsonPath("$.data.attachmentId").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    void record_unconfirmedShare_409InvalidState() throws Exception {
        record(lin).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        assertThat(count("payment")).isZero();
    }

    @Test
    void record_payerOwnShare_403() throws Exception {
        record(zhou).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void record_callerWithoutShare_403() throws Exception {
        record(outsider).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void record_notAcknowledged_400() throws Exception {
        confirm(lin).andExpect(status().isOk());
        for (String b : List.of(body(1, false, "WECHAT", paidAt()), body(1, null, "WECHAT", paidAt()))) {
            record(lin, UUID.randomUUID().toString(), b).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        }
        assertThat(count("payment")).isZero();
    }

    @Test
    void record_invalidFields_400() throws Exception {
        confirm(lin).andExpect(status().isOk());
        String future = clock.instant().plus(Duration.ofMinutes(6)).toString();
        for (String b : List.of(body(null, true, "WECHAT", paidAt()), body(1, true, "BITCOIN", paidAt()),
                body(1, true, null, paidAt()), body(1, true, "CASH", null), body(1, true, "CASH", "yesterday"),
                body(1, true, "CASH", future))) {
            record(lin, UUID.randomUUID().toString(), b).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        }
        assertThat(count("payment")).isZero();
    }

    @Test
    void record_paidAtWithinClockSkew_accepted() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin, UUID.randomUUID().toString(), body(1, true, "CASH", clock.instant().plus(Duration.ofMinutes(4)).toString()))
                .andExpect(status().isOk());
    }

    @Test
    void record_attachmentOfOtherRoom_404() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin, UUID.randomUUID().toString(), okBody().replaceFirst("\\{", "{\"attachmentId\":999999,"))
                .andExpect(status().isNotFound());
        assertThat(count("payment")).isZero();
    }

    @Test
    void record_withoutIdempotencyKey_400() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin, null, okBody()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("IDEMPOTENCY_KEY_REQUIRED"));
    }

    @Test
    void record_sameKeyTwice_onePayment() throws Exception {
        confirm(lin).andExpect(status().isOk());
        String key = UUID.randomUUID().toString();
        record(lin, key, okBody()).andExpect(status().isOk());
        record(lin, key, okBody()).andExpect(status().isOk()).andExpect(jsonPath("$.data.amount").value("62.15"));
        assertThat(count("payment")).isEqualTo(1);
        assertThat(events("PAYMENT_SUBMITTED")).isEqualTo(1);
    }

    @Test
    void recordPayment_secondKeySameShare_rejected() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin, UUID.randomUUID().toString(), okBody()).andExpect(status().isOk());
        record(lin, UUID.randomUUID().toString(), okBody()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        assertThat(count("payment")).isEqualTo(1);
    }

    @Test
    void record_concurrentDifferentKeys_onePayment() throws Exception {
        confirm(lin).andExpect(status().isOk());
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<Integer> call = () -> {
                ready.countDown();
                if (!go.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("start signal never came");
                }
                return record(lin, UUID.randomUUID().toString(), okBody()).andReturn().getResponse().getStatus();
            };
            Future<Integer> a = pool.submit(call);
            Future<Integer> b = pool.submit(call);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            List<Integer> statuses = List.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS));
            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdownNow();
        }
        assertThat(count("payment")).isEqualTo(1);
        assertThat(shareStatus(lin)).isEqualTo("PENDING_VERIFY");
    }

    @Test
    void record_staleVersion_409() throws Exception {
        confirm(lin).andExpect(status().isOk());
        record(lin, UUID.randomUUID().toString(), body(2, true, "WECHAT", paidAt())).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"));
        assertThat(count("payment")).isZero();
    }

    @Test
    void record_voidExpense_409() throws Exception {
        confirm(lin).andExpect(status().isOk());
        mvc.perform(req("/api/rooms/" + room + "/expenses/" + expense + "/void", zhou, null, "{\"reason\":\"oops\"}"))
                .andExpect(status().isOk());
        record(lin).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void verify_byPayee_settlesShare_eventRecorded() throws Exception {
        long pid = submitted(lin);
        verify(zhou, pid, UUID.randomUUID().toString()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentState").value("PARTIAL"))
                .andExpect(jsonPath("$.data.permissions.verifiablePaymentIds.length()").value(0))
                .andExpect(jsonPath("$.data.shares[?(@.name=='Lin Xiao')].paymentStatus").value("SETTLED"));
        assertThat(shareStatus(lin)).isEqualTo("SETTLED");
        assertThat(jdbc.queryForObject("SELECT status FROM payment WHERE id=?", String.class, pid)).isEqualTo("VERIFIED");
        assertThat(jdbc.queryForObject("SELECT verified_at IS NOT NULL FROM payment WHERE id=?", Boolean.class, pid)).isTrue();
        assertThat(events("PAYMENT_VERIFIED")).isEqualTo(1);
    }

    @Test
    void verify_byNonPayee_403() throws Exception {
        long pid = submitted(lin);
        verify(chen, pid, UUID.randomUUID().toString()).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
        verify(lin, pid, UUID.randomUUID().toString()).andExpect(status().isForbidden());
        assertThat(shareStatus(lin)).isEqualTo("PENDING_VERIFY");
    }

    @Test
    void verify_alreadyVerified_409() throws Exception {
        long pid = submitted(lin);
        verify(zhou, pid, UUID.randomUUID().toString()).andExpect(status().isOk());
        verify(zhou, pid, UUID.randomUUID().toString()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
        assertThat(events("PAYMENT_VERIFIED")).isEqualTo(1);
    }

    @Test
    void verify_sameKeyTwice_replays() throws Exception {
        long pid = submitted(lin);
        String key = UUID.randomUUID().toString();
        verify(zhou, pid, key).andExpect(status().isOk());
        verify(zhou, pid, key).andExpect(status().isOk());
        assertThat(events("PAYMENT_VERIFIED")).isEqualTo(1);
    }

    @Test
    void verify_withoutKey_400() throws Exception {
        long pid = submitted(lin);
        verify(zhou, pid, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("IDEMPOTENCY_KEY_REQUIRED"));
    }

    @Test
    void verify_unknownPayment_404() throws Exception {
        verify(zhou, 987654, UUID.randomUUID().toString()).andExpect(status().isNotFound());
    }

    @Test
    void verify_paymentOfVoidedExpense_409() throws Exception {
        long pid = submitted(lin);
        mvc.perform(req("/api/rooms/" + room + "/expenses/" + expense + "/void", zhou, null, "{\"reason\":\"oops\"}"))
                .andExpect(status().isOk());
        verify(zhou, pid, UUID.randomUUID().toString()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void reject_byPayee_withReason_shareBackToUnpaid_canPayAgain() throws Exception {
        long pid = submitted(lin);
        reject(zhou, pid, "  Nothing received  ").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shares[?(@.name=='Lin Xiao')].paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.data.permissions.verifiablePaymentIds.length()").value(0));
        assertThat(jdbc.queryForObject("SELECT status FROM payment WHERE id=?", String.class, pid)).isEqualTo("REJECTED");
        assertThat(jdbc.queryForObject("SELECT reject_reason FROM payment WHERE id=?", String.class, pid))
                .isEqualTo("Nothing received");
        assertThat(events("PAYMENT_REJECTED")).isEqualTo(1);

        record(lin).andExpect(status().isOk());
        assertThat(count("payment")).isEqualTo(2);
        assertThat(shareStatus(lin)).isEqualTo("PENDING_VERIFY");
    }

    @Test
    void reject_invalidReason_400() throws Exception {
        long pid = submitted(lin);
        for (String r : new String[]{null, "", "   ", "x".repeat(201)}) {
            reject(zhou, pid, r).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        }
        assertThat(shareStatus(lin)).isEqualTo("PENDING_VERIFY");
    }

    @Test
    void reject_byNonPayee_403_andAlreadyRejected_409() throws Exception {
        long pid = submitted(lin);
        reject(chen, pid, "no").andExpect(status().isForbidden());
        reject(zhou, pid, "no").andExpect(status().isOk());
        reject(zhou, pid, "no").andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void fullySettled_paymentStateSettled() throws Exception {
        long p1 = submitted(lin);
        long p2 = submitted(chen);
        verify(zhou, p1, UUID.randomUUID().toString()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentState").value("PARTIAL"));
        verify(zhou, p2, UUID.randomUUID().toString()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentState").value("SETTLED"));
    }
}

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

import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class ExpenseCreateTest extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    TransactionTemplate tx;

    long room;
    long lin;
    long zhou;
    long chen;
    String linToken;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        chen = fx.user("Chen", "chen");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        linToken = fx.tokenFor(lin);
    }

    String body(String title, String amount, long payer, String occurredOn, String split, String participants) {
        return """
                {"title":"%s","amount":"%s","category":"UTILITIES","payerId":%d,"occurredOn":"%s",
                 "splitMethod":"%s","participants":%s}""".formatted(title, amount, payer, occurredOn, split, participants);
    }

    String equalBody(String amount, long... users) {
        StringBuilder p = new StringBuilder("[");
        for (int i = 0; i < users.length; i++) {
            p.append(i > 0 ? "," : "").append("{\"userId\":").append(users[i]).append("}");
        }
        return body("Electricity bill", amount, lin, "2026-12-10", "EQUAL", p.append("]").toString());
    }

    ResultActions create(String token, String key, String json) throws Exception {
        var req = post("/api/rooms/" + room + "/expenses").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json);
        if (key != null) {
            req.header("Idempotency-Key", key);
        }
        return mvc.perform(req);
    }

    ResultActions create(String json) throws Exception {
        return create(linToken, UUID.randomUUID().toString(), json);
    }

    @Test
    void create_equalSplit_persistsSnapshotAndInitialStates() throws Exception {
        create(equalBody("100.00", lin, zhou, chen))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("E-202612-001"))
                .andExpect(jsonPath("$.data.totalAmount").value("100.00"))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.payer.name").value("Lin Xiao"))
                .andExpect(jsonPath("$.data.createdBy.id").value(lin))
                .andExpect(jsonPath("$.data.splitMethod").value("EQUAL"))
                .andExpect(jsonPath("$.data.note").doesNotExist())
                .andExpect(jsonPath("$.data.attachment").doesNotExist())
                .andExpect(jsonPath("$.data.confirmedCount").value(1))
                .andExpect(jsonPath("$.data.participantCount").value(3))
                .andExpect(jsonPath("$.data.allConfirmed").value(false))
                .andExpect(jsonPath("$.data.paymentState").value("UNPAID"))
                .andExpect(jsonPath("$.data.createdAt").value("2026-12-10T01:00:00Z"))
                .andExpect(jsonPath("$.data.shares.length()").value(3))
                .andExpect(jsonPath("$.data.shares[0].userId").value(lin))
                .andExpect(jsonPath("$.data.shares[0].amount").value("33.34"))
                .andExpect(jsonPath("$.data.shares[0].confirmStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.shares[0].paymentStatus").value("ADVANCED"))
                .andExpect(jsonPath("$.data.shares[0].isPayer").value(true))
                .andExpect(jsonPath("$.data.shares[0].activePayment").doesNotExist())
                .andExpect(jsonPath("$.data.shares[1].name").value("Zhou"))
                .andExpect(jsonPath("$.data.shares[1].amount").value("33.33"))
                .andExpect(jsonPath("$.data.shares[1].confirmStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.shares[1].paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.data.shares[1].isPayer").value(false))
                .andExpect(jsonPath("$.data.shares[2].amount").value("33.33"))
                .andExpect(jsonPath("$.data.permissions.canEdit").value(true))
                .andExpect(jsonPath("$.data.permissions.canVoid").value(true))
                .andExpect(jsonPath("$.data.permissions.canConfirm").value(false))
                .andExpect(jsonPath("$.data.permissions.verifiablePaymentIds.length()").value(0));

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense_share WHERE expense_version = 1", Integer.class))
                .isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT occurred_on FROM expense", java.sql.Date.class).toString())
                .isEqualTo("2026-12-10");
    }

    @Test
    void create_asNonCreatorParticipant_seesOwnPermissions() throws Exception {
        long id = fx.expense(room, lin, lin, "90.00", List.of(lin, zhou, chen));
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + id).header("Authorization", "Bearer " + fx.tokenFor(zhou)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.permissions.canConfirm").value(true))
                .andExpect(jsonPath("$.data.permissions.canDispute").value(true))
                .andExpect(jsonPath("$.data.permissions.canPay").value(false))
                .andExpect(jsonPath("$.data.permissions.canEdit").value(false));
    }

    @Test
    void create_payerNotParticipant_hasNoShare() throws Exception {
        create(body("Pizza", "60.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d},{\"userId\":%d}]".formatted(zhou, chen)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shares.length()").value(2))
                .andExpect(jsonPath("$.data.shares[0].paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.data.shares[0].isPayer").value(false))
                .andExpect(jsonPath("$.data.confirmedCount").value(0));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense_share WHERE payment_status = 'ADVANCED'", Integer.class))
                .isZero();
    }

    @Test
    void create_customSplit_usesGivenAmounts() throws Exception {
        create(body("Wifi", "100.00", zhou, "2026-12-10", "CUSTOM",
                "[{\"userId\":%d,\"amount\":\"70.00\"},{\"userId\":%d,\"amount\":\"30.00\"}]".formatted(lin, zhou)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.splitMethod").value("CUSTOM"))
                .andExpect(jsonPath("$.data.shares[0].amount").value("70.00"))
                .andExpect(jsonPath("$.data.shares[0].paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.data.shares[1].amount").value("30.00"))
                .andExpect(jsonPath("$.data.shares[1].paymentStatus").value("ADVANCED"))
                .andExpect(jsonPath("$.data.shares[1].isPayer").value(true));
    }

    @Test
    void create_equalSplit_ignoresParticipantAmounts() throws Exception {
        create(body("Soap", "10.00", lin, "2026-12-10", "EQUAL",
                "[{\"userId\":%d,\"amount\":\"9.00\"},{\"userId\":%d,\"amount\":\"1.00\"}]".formatted(lin, zhou)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.shares[0].amount").value("5.00"))
                .andExpect(jsonPath("$.data.shares[1].amount").value("5.00"));
    }

    @Test
    void create_customMissingAmount_400Validation() throws Exception {
        create(body("Wifi", "100.00", lin, "2026-12-10", "CUSTOM",
                "[{\"userId\":%d,\"amount\":\"100.00\"},{\"userId\":%d}]".formatted(lin, zhou)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_codeIsPerRoomPerMonth() throws Exception {
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-001"));
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-002"));
        create(body("Old", "10.00", lin, "2026-11-30", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(jsonPath("$.data.code").value("E-202611-001"));
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-003"));
    }

    @Test
    void create_codeSequenceKeepsGoingPast999() throws Exception {
        jdbc.update("INSERT INTO expense (room_id, code, title, category, total_amount, payer_id, occurred_on, split_method,"
                + " version, status, created_by, created_at, updated_at) VALUES (?, 'E-202612-999', 't', 'OTHER', 1.00, ?,"
                + " '2026-12-01', 'EQUAL', 1, 'ACTIVE', ?, NOW(3), NOW(3))", room, lin, lin);
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-1000"));
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-1001"));
    }

    @Test
    void create_codeSequenceIsPerRoom() throws Exception {
        long other = fx.room();
        fx.member(other, lin, Role.ADMIN);
        mvc.perform(post("/api/rooms/" + other + "/expenses").header("Authorization", "Bearer " + linToken)
                        .header("Idempotency-Key", UUID.randomUUID().toString()).contentType(MediaType.APPLICATION_JSON)
                        .content(body("Other room", "10.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin))))
                .andExpect(jsonPath("$.data.code").value("E-202612-001"));
        create(equalBody("10.00", lin, zhou)).andExpect(jsonPath("$.data.code").value("E-202612-001"));
    }

    @Test
    void create_customSumMismatch_400WithMessage() throws Exception {
        create(body("Wifi", "100.00", lin, "2026-12-10", "CUSTOM",
                "[{\"userId\":%d,\"amount\":\"60.00\"},{\"userId\":%d,\"amount\":\"39.99\"}]".formatted(lin, zhou)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("SHARE_SUM_MISMATCH"))
                .andExpect(jsonPath("$.msg").value("Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short)."));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isZero();
    }

    @Test
    void create_shareTooSmall_400() throws Exception {
        create(equalBody("0.02", lin, zhou, chen))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("SHARE_TOO_SMALL"));
    }

    @Test
    void create_invalidAmount_400() throws Exception {
        for (String bad : List.of("1e3", "12.", ".5", "0.00", "1,000", " 12.50 ", "1000000")) {
            create(equalBody(bad, lin, zhou)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("INVALID_AMOUNT"));
        }
    }

    @Test
    void create_participantNotActiveMember_rejected() throws Exception {
        long left = fx.user("Wang", "wang");
        fx.member(room, left, Role.MEMBER, "LEFT");
        create(equalBody("30.00", lin, left))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value(org.hamcrest.Matchers.containsString("Wang")));
        long stranger = fx.user("Nobody", "nobody");
        create(equalBody("30.00", lin, stranger)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isZero();
    }

    @Test
    void create_payerNotActiveMember_rejected() throws Exception {
        long left = fx.user("Wang", "wang");
        fx.member(room, left, Role.MEMBER, "LEFT");
        create(body("Bill", "30.00", left, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value(org.hamcrest.Matchers.containsString("Payer")));
    }

    @Test
    void create_occurredOnTomorrowInRoomTz_rejected() throws Exception {
        clock.setInstant(Instant.parse("2026-11-30T16:30:00Z")); // Dec 1, 00:30 in Asia/Shanghai
        create(body("Bill", "30.00", lin, "2026-12-01", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("E-202612-001"));
        create(body("Bill", "30.00", lin, "2026-12-02", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_titleTooLong_400() throws Exception {
        create(body("x".repeat(41), "30.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        create(body("   ", "30.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        create(body("  " + "x".repeat(40) + "  ", "30.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.title").value("x".repeat(40)));
    }

    @Test
    void create_noteTooLong_400_blankNoteBecomesNull() throws Exception {
        String base = body("Bill", "30.00", lin, "2026-12-10", "EQUAL", "[{\"userId\":%d}]".formatted(lin));
        create(base.replace("\"splitMethod\"", "\"note\":\"" + "n".repeat(201) + "\",\"splitMethod\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        create(base.replace("\"splitMethod\"", "\"note\":\"   \",\"splitMethod\""))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.note").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT note FROM expense", String.class)).isNull();
    }

    @Test
    void create_noParticipants_400() throws Exception {
        create(body("Bill", "30.00", lin, "2026-12-10", "EQUAL", "[]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_duplicateParticipants_400() throws Exception {
        create(equalBody("30.00", lin, zhou, zhou))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_badEnum_400() throws Exception {
        create(equalBody("30.00", lin, zhou).replace("UTILITIES", "FOOD"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        create(equalBody("30.00", lin, zhou).replace("\"EQUAL\"", "\"HALF\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_attachmentOfOtherRoom_404_ownRoomAttached() throws Exception {
        long otherRoom = fx.room();
        jdbc.update("INSERT INTO attachment (room_id, object_key, file_name, content_type, size, uploaded_by, created_at)"
                + " VALUES (?, 'k1', 'a.pdf', 'application/pdf', 5, ?, NOW(3))", otherRoom, lin);
        jdbc.update("INSERT INTO attachment (room_id, object_key, file_name, content_type, size, uploaded_by, created_at)"
                + " VALUES (?, 'k2', 'b.pdf', 'application/pdf', 7, ?, NOW(3))", room, lin);
        long foreign = jdbc.queryForObject("SELECT id FROM attachment WHERE object_key='k1'", Long.class);
        long own = jdbc.queryForObject("SELECT id FROM attachment WHERE object_key='k2'", Long.class);
        String base = equalBody("30.00", lin, zhou);
        create(base.replace("\"splitMethod\"", "\"attachmentId\":" + foreign + ",\"splitMethod\""))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
        create(base.replace("\"splitMethod\"", "\"attachmentId\":" + own + ",\"splitMethod\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attachment.id").value(own))
                .andExpect(jsonPath("$.data.attachment.fileName").value("b.pdf"))
                .andExpect(jsonPath("$.data.attachment.size").value(7));
    }

    @Test
    void create_withoutIdempotencyKey_400() throws Exception {
        create(linToken, null, equalBody("30.00", lin, zhou))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("IDEMPOTENCY_KEY_REQUIRED"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isZero();
    }

    @Test
    void create_nonMember_forbidden() throws Exception {
        long stranger = fx.user("Nobody", "nobody");
        create(fx.tokenFor(stranger), UUID.randomUUID().toString(), equalBody("30.00", lin, zhou))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void create_sameKeyTwice_onlyOneExpense() throws Exception {
        String key = UUID.randomUUID().toString();
        String json = equalBody("30.00", lin, zhou);
        String first = create(linToken, key, json).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String second = create(linToken, key, json).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense_share", Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense_event", Integer.class)).isEqualTo(1);
        assertThat(second).isEqualTo(first);
    }

    @Test
    void create_sameKeyDifferentBody_422() throws Exception {
        String key = UUID.randomUUID().toString();
        create(linToken, key, equalBody("30.00", lin, zhou)).andExpect(status().isOk());
        create(linToken, key, equalBody("31.00", lin, zhou))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode").value("IDEMPOTENCY_KEY_REUSED"));
    }

    @Test
    void create_failedValidation_leavesNothingBehind() throws Exception {
        // A rejected request must not burn the idempotency key: fix the body and retry with the same key.
        String key = UUID.randomUUID().toString();
        create(linToken, key, equalBody("0.02", lin, zhou, chen)).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM idempotency_record", Integer.class)).isZero();
    }

    @Test
    void create_recordsCreatedEvent() throws Exception {
        create(equalBody("100.00", lin, zhou, chen))
                .andExpect(jsonPath("$.data.events.length()").value(1))
                .andExpect(jsonPath("$.data.events[0].type").value("CREATED"))
                .andExpect(jsonPath("$.data.events[0].actorName").value("Lin Xiao"))
                .andExpect(jsonPath("$.data.events[0].payload.amount").value("100.00"))
                .andExpect(jsonPath("$.data.events[0].payload.participantCount").value(3))
                .andExpect(jsonPath("$.data.events[0].createdAt").value("2026-12-10T01:00:00Z"));
        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM expense_event");
        assertThat(row.get("room_id")).isEqualTo(room);
        assertThat(row.get("actor_id")).isEqualTo(lin);
    }

    @Test
    void detail_returnsSameAsCreate_andLeftActorNameStillShown() throws Exception {
        long id = fx.expense(room, lin, lin, "248.60", List.of(lin, zhou, chen));
        jdbc.update("UPDATE room_member SET status='LEFT' WHERE user_id = ?", zhou);
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + id).header("Authorization", "Bearer " + linToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(id))
                .andExpect(jsonPath("$.data.totalAmount").value("248.60"))
                .andExpect(jsonPath("$.data.shares[1].name").value("Zhou"));
    }

    @Test
    void detail_otherRoom_404() throws Exception {
        long id = fx.expense(room, lin, lin, "248.60", List.of(lin, zhou));
        long otherRoom = fx.room();
        fx.member(otherRoom, lin, Role.MEMBER);
        mvc.perform(get("/api/rooms/" + otherRoom + "/expenses/" + id).header("Authorization", "Bearer " + linToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
        mvc.perform(get("/api/rooms/" + room + "/expenses/99999").header("Authorization", "Bearer " + linToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void create_concurrentSameMonth_bothGetDistinctCodes() throws Exception {
        // B's repeatable-read snapshot is fixed before A commits -001; B must still see it when it takes the code.
        String codeB = tx.execute(status -> {
            jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class);
            String codeA = CompletableFuture.supplyAsync(() -> {
                try {
                    return create(equalBody("10.00", lin, zhou)).andExpect(status().isOk()).andReturn()
                            .getResponse().getContentAsString();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }).join();
            assertThat(codeA).contains("E-202612-001");
            try {
                // MockMvc runs on this thread, so the service joins this transaction.
                return create(equalBody("20.00", lin, zhou)).andExpect(status().isOk()).andReturn()
                        .getResponse().getContentAsString();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });
        assertThat(codeB).contains("E-202612-002");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isEqualTo(2);
    }
}

package com.tongshe.repair;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RepairStatusTest extends RepairTestBase {

    @Test
    void advance_fullPath_byNonReporter() throws Exception {
        long id = createRepairId(zhouToken);
        postStatus(chenToken, id, "SUBMITTED", "ACCEPTED", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACCEPTED"));
        postStatus(chenToken, id, "ACCEPTED", "IN_PROGRESS", "Plumber booked").andExpect(status().isOk());
        postStatus(chenToken, id, "IN_PROGRESS", "REVIEW", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REVIEW"));
        var rows = jdbc.queryForList("SELECT from_status, to_status, note FROM repair_update WHERE repair_id = ? "
                + "AND from_status IS NOT NULL ORDER BY id", id);
        assertThat(rows).hasSize(3);
        assertThat(rows.get(0)).containsEntry("from_status", "SUBMITTED").containsEntry("to_status", "ACCEPTED");
        assertThat(rows.get(1)).containsEntry("from_status", "ACCEPTED").containsEntry("to_status", "IN_PROGRESS")
                .containsEntry("note", "Plumber booked");
        assertThat(rows.get(2)).containsEntry("from_status", "IN_PROGRESS").containsEntry("to_status", "REVIEW");
    }

    @Test
    void skipStep_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        postStatus(zhouToken, id, "SUBMITTED", "IN_PROGRESS", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void illegalEdge_isInvalidStateEvenWhenExpectedIsStale() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED");
        postStatus(zhouToken, id, "SUBMITTED", "DONE", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void staleExpected_returnsRepairUpdated() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED");
        postStatus(chenToken, id, "SUBMITTED", "ACCEPTED", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("REPAIR_UPDATED"))
                .andExpect(jsonPath("$.msg").value("This ticket was just updated"));
    }

    @Test
    void unknownTicket_notFound() throws Exception {
        postStatus(zhouToken, 9999, "SUBMITTED", "ACCEPTED", null).andExpect(status().isNotFound());
    }

    @Test
    void status_concurrentSameTransition_oneWins() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED");
        int before = updateCount(id);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<String>> results = new ArrayList<>();
            for (String token : List.of(zhouToken, chenToken)) {
                results.add(pool.submit(() -> {
                    start.await();
                    var r = postStatus(token, id, "ACCEPTED", "IN_PROGRESS", null).andReturn().getResponse();
                    return r.getStatus() == 200 ? "200"
                            : r.getStatus() + " " + JsonPath.<String>read(r.getContentAsString(), "$.errorCode");
                }));
            }
            start.countDown();
            List<String> outcomes = new ArrayList<>();
            for (Future<String> f : results) {
                outcomes.add(f.get());
            }
            Collections.sort(outcomes);
            assertThat(outcomes).containsExactly("200", "409 REPAIR_UPDATED");
        } finally {
            pool.shutdownNow();
        }
        assertThat(updateCount(id)).isEqualTo(before + 1);
        assertThat(jdbc.queryForObject("SELECT status FROM repair_ticket WHERE id = ?", String.class, id))
                .isEqualTo("IN_PROGRESS");
    }

    @Test
    void accept_byOtherMember_forbidden() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(chenToken, id, "REVIEW", "DONE", null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void accept_byReporter_setsClosedAt() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(zhouToken, id, "REVIEW", "DONE", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"))
                .andExpect(jsonPath("$.data.closedAt").exists());
        assertThat(jdbc.queryForObject("SELECT closed_at FROM repair_ticket WHERE id = ?", Timestamp.class, id))
                .isNotNull();
    }

    @Test
    void accept_byAdmin_allowed() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(linToken, id, "REVIEW", "DONE", null).andExpect(status().isOk());
    }

    @Test
    void review_reporterLeft_adminAccepts() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        jdbc.update("UPDATE room_member SET status = 'LEFT' WHERE room_id = ? AND user_id = ?", room, zhou);
        postStatus(linToken, id, "REVIEW", "DONE", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"));
        long other = createRepairId(chenToken);
        walkTo(other, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(zhouToken, other, "REVIEW", "DONE", null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void reopen_requiresReason() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(zhouToken, id, "REVIEW", "IN_PROGRESS", "").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        postStatus(zhouToken, id, "REVIEW", "IN_PROGRESS", null).andExpect(status().isBadRequest());
        postStatus(zhouToken, id, "REVIEW", "IN_PROGRESS", "Still dripping").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"));
        assertThat(jdbc.queryForObject("SELECT note FROM repair_update WHERE repair_id = ? ORDER BY id DESC LIMIT 1",
                String.class, id)).isEqualTo("Still dripping");
    }

    @Test
    void reopen_reasonBecomesBoardLatestNote() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW");
        postStatus(zhouToken, id, "REVIEW", "IN_PROGRESS", "Still dripping").andExpect(status().isOk());
        getBoard(chenToken).andExpect(jsonPath("$.data.latestNote.repairId").value(id))
                .andExpect(jsonPath("$.data.latestNote.actorName").value("Zhou"))
                .andExpect(jsonPath("$.data.latestNote.note").value("Still dripping"));
    }

    @Test
    void withdraw_byReporterWithReason_closes() throws Exception {
        long id = createRepairId(zhouToken);
        postStatus(zhouToken, id, "SUBMITTED", "CANCELLED", "Fixed it myself").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.closedAt").exists());
        postStatus(chenToken, createRepairId(zhouToken), "SUBMITTED", "CANCELLED", "no").andExpect(status().isForbidden());
        long other = createRepairId(zhouToken);
        postStatus(zhouToken, other, "SUBMITTED", "CANCELLED", " ").andExpect(status().isBadRequest());
    }

    @Test
    void withdraw_withActiveLinkedCost_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        long expense = linkCost(id);
        postStatus(zhouToken, id, "SUBMITTED", "CANCELLED", "Not needed").andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"))
                .andExpect(jsonPath("$.msg").value("Void the linked repair costs first."));
        assertThat(expense).isPositive();
    }

    @Test
    void withdraw_afterCostVoided_allowed() throws Exception {
        long id = createRepairId(zhouToken);
        long expense = linkCost(id);
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/void")
                .header("Authorization", "Bearer " + linToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"mistake\"}")).andExpect(status().isOk());
        postStatus(zhouToken, id, "SUBMITTED", "CANCELLED", "Not needed").andExpect(status().isOk());
    }

    @Test
    void withdraw_doneTicket_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        walkTo(id, "ACCEPTED", "IN_PROGRESS", "REVIEW", "DONE");
        postStatus(zhouToken, id, "DONE", "CANCELLED", "oops").andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void withdraw_vsLinkCost_concurrent_neverBoth() throws Exception {
        for (int i = 0; i < 5; i++) {
            long id = createRepairId(zhouToken);
            CountDownLatch start = new CountDownLatch(1);
            ExecutorService pool = Executors.newFixedThreadPool(2);
            try {
                Future<Integer> withdraw = pool.submit(() -> {
                    start.await();
                    return postStatus(zhouToken, id, "SUBMITTED", "CANCELLED", "Not needed").andReturn()
                            .getResponse().getStatus();
                });
                Future<Integer> link = pool.submit(() -> {
                    start.await();
                    return createExpense(id).andReturn().getResponse().getStatus();
                });
                start.countDown();
                List<Integer> codes = new ArrayList<>(List.of(withdraw.get(), link.get()));
                Collections.sort(codes);
                assertThat(codes).as("iteration %d", i).containsExactly(200, 409);
            } finally {
                pool.shutdownNow();
            }
            String status = jdbc.queryForObject("SELECT status FROM repair_ticket WHERE id = ?", String.class, id);
            int active = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM expense WHERE repair_id = ? AND status = 'ACTIVE'", Integer.class, id);
            assertThat("CANCELLED".equals(status) && active > 0)
                    .as("iteration %d: status=%s activeLinked=%d", i, status, active).isFalse();
        }
    }

    @Test
    void linkCost_vsRepairCreate_noDeadlock() throws Exception {
        long id = createRepairId(zhouToken);
        for (int i = 0; i < 25; i++) {
            CountDownLatch start = new CountDownLatch(1);
            ExecutorService pool = Executors.newFixedThreadPool(2);
            try {
                Future<Integer> create = pool.submit(() -> {
                    start.await();
                    return createRepair(chenToken, repairBody()).andReturn().getResponse().getStatus();
                });
                Future<Integer> link = pool.submit(() -> {
                    start.await();
                    return createExpense(id).andReturn().getResponse().getStatus();
                });
                start.countDown();
                assertThat(create.get()).as("iteration %d repair create", i).isEqualTo(200);
                assertThat(link.get()).as("iteration %d linked expense", i).isEqualTo(200);
            } finally {
                pool.shutdownNow();
            }
        }
    }

    private org.springframework.test.web.servlet.ResultActions createExpense(long repairId) throws Exception {
        String body = """
                {"title":"Plumber","amount":"60.00","category":"REPAIRS","payerId":%d,"occurredOn":"2026-12-10",
                 "splitMethod":"EQUAL","participants":[{"userId":%d},{"userId":%d}],"repairId":%d}"""
                .formatted(lin, lin, zhou, repairId);
        return mvc.perform(post("/api/rooms/" + room + "/expenses").header("Authorization", "Bearer " + linToken)
                .header("Idempotency-Key", UUID.randomUUID().toString()).contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private long linkCost(long repairId) throws Exception {
        String res = createExpense(repairId).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(res, "$.data.id")).longValue();
    }
}

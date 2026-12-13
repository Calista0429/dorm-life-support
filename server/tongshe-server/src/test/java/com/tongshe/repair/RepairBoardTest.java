package com.tongshe.repair;

import org.junit.jupiter.api.Test;

import java.sql.Timestamp;
import java.time.Instant;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

class RepairBoardTest extends RepairTestBase {

    static final Instant T1 = Instant.parse("2026-12-10T02:00:00Z");
    static final Instant T2 = Instant.parse("2026-12-10T03:00:00Z");
    static final Instant T3 = Instant.parse("2026-12-10T04:00:00Z");

    @Test
    void board_groupsOpenAndDone() throws Exception {
        long submitted = createRepairId(zhouToken);
        long review = createRepairId(zhouToken);
        long done = createRepairId(zhouToken);
        setStatus(review, "REVIEW", T2, null);
        setStatus(done, "DONE", T3, T3);
        getBoard(chenToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.open.length()").value(2))
                .andExpect(jsonPath("$.data.open[0].id").value(review))
                .andExpect(jsonPath("$.data.open[0].status").value("REVIEW"))
                .andExpect(jsonPath("$.data.open[0].reporterName").value("Zhou"))
                .andExpect(jsonPath("$.data.open[0].hasLinkedCost").value(false))
                .andExpect(jsonPath("$.data.open[1].id").value(submitted))
                .andExpect(jsonPath("$.data.done.length()").value(1))
                .andExpect(jsonPath("$.data.done[0].id").value(done))
                .andExpect(jsonPath("$.data.done[0].closedAt").exists());
    }

    @Test
    void board_doneCappedAt20() throws Exception {
        for (int i = 0; i < 22; i++) {
            long id = createRepairId(zhouToken);
            setStatus(id, "DONE", T1, T1.plusSeconds(i));
        }
        getBoard(zhouToken).andExpect(jsonPath("$.data.done.length()").value(20))
                // Newest closed first: the 22nd ticket.
                .andExpect(jsonPath("$.data.done[0].code").value("R-202612-022"));
    }

    @Test
    void board_cancelledOnlyInClosedList() throws Exception {
        long id = createRepairId(zhouToken);
        setStatus(id, "CANCELLED", T2, T2);
        getBoard(zhouToken).andExpect(jsonPath("$.data.open.length()").value(0))
                .andExpect(jsonPath("$.data.done.length()").value(0));
        mvc.perform(get("/api/rooms/" + room + "/repairs/closed").header("Authorization", "Bearer " + zhouToken))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].status").value("CANCELLED"));
    }

    @Test
    void board_latestNoteIsNewestNoteInRoom() throws Exception {
        long first = createRepairId(zhouToken);
        long second = createRepairId(chenToken);
        getBoard(zhouToken).andExpect(jsonPath("$.data.latestNote").value(org.hamcrest.Matchers.nullValue()));
        insertNote(first, zhou, "Plumber coming Friday", T1);
        insertNote(second, chen, "Part ordered", T2);
        insertNote(first, zhou, "Older than the others", T1.minusSeconds(60));
        getBoard(zhouToken)
                .andExpect(jsonPath("$.data.latestNote.repairId").value(second))
                .andExpect(jsonPath("$.data.latestNote.repairTitle").value("Leaking tap"))
                .andExpect(jsonPath("$.data.latestNote.actorName").value("Chen"))
                .andExpect(jsonPath("$.data.latestNote.note").value("Part ordered"));
    }

    @Test
    void closed_pagedByClosedAtDesc() throws Exception {
        long a = createRepairId(zhouToken);
        long b = createRepairId(zhouToken);
        long c = createRepairId(zhouToken);
        setStatus(a, "DONE", T1, T1);
        setStatus(b, "CANCELLED", T3, T3);
        setStatus(c, "DONE", T2, T2);
        mvc.perform(get("/api/rooms/" + room + "/repairs/closed?page=1&pageSize=2")
                        .header("Authorization", "Bearer " + zhouToken))
                .andExpect(jsonPath("$.data.total").value(3))
                .andExpect(jsonPath("$.data.records.length()").value(2))
                .andExpect(jsonPath("$.data.records[0].id").value(b))
                .andExpect(jsonPath("$.data.records[1].id").value(c));
        mvc.perform(get("/api/rooms/" + room + "/repairs/closed?page=2&pageSize=2")
                        .header("Authorization", "Bearer " + zhouToken))
                .andExpect(jsonPath("$.data.records.length()").value(1))
                .andExpect(jsonPath("$.data.records[0].id").value(a));
    }

    @Test
    void closed_badPageSize_400() throws Exception {
        mvc.perform(get("/api/rooms/" + room + "/repairs/closed?pageSize=51")
                        .header("Authorization", "Bearer " + zhouToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("page must be >= 1 and pageSize 1..50"));
    }

    @Test
    void detail_permissionsReflectReviewer() throws Exception {
        long id = createRepairId(zhouToken);
        setStatus(id, "REVIEW", T1, null);
        getRepair(zhouToken, id).andExpect(jsonPath("$.data.permissions.canReview").value(true))
                .andExpect(jsonPath("$.data.permissions.canAdvance").value(false));
        getRepair(chenToken, id).andExpect(jsonPath("$.data.permissions.canReview").value(false))
                .andExpect(jsonPath("$.data.permissions.canWithdraw").value(false));
        getRepair(linToken, id).andExpect(jsonPath("$.data.permissions.canReview").value(true));
    }

    @Test
    void detail_linkedActiveExpenses_listedWithShareCounts() throws Exception {
        long id = createRepairId(zhouToken);
        long active = fx.expense(room, lin, lin, "30.00", java.util.List.of(lin, zhou, chen));
        long voided = fx.expense(room, lin, lin, "10.00", java.util.List.of(lin, zhou));
        jdbc.update("UPDATE expense SET repair_id = ? WHERE id IN (?, ?)", id, active, voided);
        jdbc.update("UPDATE expense SET status = 'VOID' WHERE id = ?", voided);
        getRepair(zhouToken, id)
                .andExpect(jsonPath("$.data.linkedExpenses.length()").value(1))
                .andExpect(jsonPath("$.data.linkedExpenses[0].id").value(active))
                .andExpect(jsonPath("$.data.linkedExpenses[0].participantCount").value(3))
                .andExpect(jsonPath("$.data.linkedExpenses[0].settledCount").value(1))
                .andExpect(jsonPath("$.data.linkedExpenses[0].paymentState").value("UNPAID"))
                .andExpect(jsonPath("$.data.permissions.hasLinkedCosts").value(true))
                .andExpect(jsonPath("$.data.permissions.canWithdraw").value(false));
        getBoard(zhouToken).andExpect(jsonPath("$.data.open[0].hasLinkedCost").value(true));
    }

    private void insertNote(long repairId, long actor, String note, Instant at) {
        jdbc.update("INSERT INTO repair_update (room_id, repair_id, actor_id, note, created_at) VALUES (?, ?, ?, ?, ?)",
                room, repairId, actor, note, Timestamp.from(at));
    }
}

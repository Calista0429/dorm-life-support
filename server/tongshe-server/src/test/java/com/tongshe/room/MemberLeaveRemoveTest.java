package com.tongshe.room;

import com.tongshe.pojo.enums.Role;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MemberLeaveRemoveTest extends MemberTestBase {

    @Test
    void leave_settled_becomesLeftAndLosesAccess() throws Exception {
        leave(b).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(1));
        mvc.perform(get("/api/rooms/" + room).header("Authorization", "Bearer " + fx.tokenFor(b)))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
        assertThat(memberStatus(b)).isEqualTo("LEFT");
        assertThat(jdbc.queryForObject("SELECT left_at FROM room_member WHERE room_id = ? AND user_id = ?",
                java.sql.Timestamp.class, room, b)).isNotNull();
    }

    @Test
    void leave_unsettled_409() throws Exception {
        expense(a, a, "100.00", a, b);
        leave(b).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("MEMBER_NOT_SETTLED"));
        assertThat(memberStatus(b)).isEqualTo("ACTIVE");
    }

    @Test
    void leave_admin_409() throws Exception {
        leave(a).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"))
                .andExpect(jsonPath("$.msg").value("Make someone else admin first."));
        assertThat(memberStatus(a)).isEqualTo("ACTIVE");
    }

    @Test
    void remove_byAdmin_settled_ok() throws Exception {
        remove(a, b).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.members.length()").value(2))
                .andExpect(jsonPath("$.data.members[?(@.userId==" + b + ")]").isEmpty());
        assertThat(memberStatus(b)).isEqualTo("LEFT");
        assertThat(jdbc.queryForObject("SELECT left_at FROM room_member WHERE room_id = ? AND user_id = ?",
                java.sql.Timestamp.class, room, b)).isNotNull();
    }

    @Test
    void remove_byMember_403() throws Exception {
        remove(b, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
        assertThat(memberStatus(c)).isEqualTo("ACTIVE");
    }

    @Test
    void remove_self_409() throws Exception {
        remove(a, a).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"))
                .andExpect(jsonPath("$.msg").value("You can't remove yourself."));
    }

    @Test
    void remove_unknownOrLeft_404() throws Exception {
        remove(a, 999999).andExpect(status().isNotFound());
        leave(c).andExpect(status().isOk());
        remove(a, c).andExpect(status().isNotFound());
    }

    @Test
    void remove_unsettled_409() throws Exception {
        expense(a, a, "100.00", a, b);
        remove(a, b).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("MEMBER_NOT_SETTLED"));
        assertThat(memberStatus(b)).isEqualTo("ACTIVE");
    }

    @Test
    void rejoin_afterLeave_clearsLeftAtAndBearsNoOldExpenses() throws Exception {
        leave(b).andExpect(status().isOk());
        long e = expense(a, a, "100.00", a, c);
        String code = fx.invite(room);
        mvc.perform(post("/api/invites/" + code + "/join").header("Authorization", "Bearer " + fx.tokenFor(b))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        assertThat(memberStatus(b)).isEqualTo("ACTIVE");
        assertThat(jdbc.queryForObject("SELECT left_at FROM room_member WHERE room_id = ? AND user_id = ?",
                java.sql.Timestamp.class, room, b)).isNull();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense_share WHERE expense_id = ? AND user_id = ?",
                Integer.class, e, b)).isZero();
        blockers(b, b).andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void leave_concurrentWithExpenseCreate_neverIncludesLeftMember() throws Exception {
        for (int i = 0; i < 20; i++) {
            long r = fx.room();
            long admin = fx.user("Admin" + i, "admin" + i);
            long member = fx.user("Member" + i, "member" + i);
            fx.member(r, admin, Role.ADMIN);
            fx.member(r, member, Role.MEMBER);
            CountDownLatch go = new CountDownLatch(1);
            CompletableFuture<Integer> leaving = CompletableFuture.supplyAsync(() -> {
                await(go);
                return call(post("/api/rooms/" + r + "/leave").header("Authorization", "Bearer " + fx.tokenFor(member)));
            });
            CompletableFuture<Integer> creating = CompletableFuture.supplyAsync(() -> {
                await(go);
                return call(post("/api/rooms/" + r + "/expenses")
                        .header("Authorization", "Bearer " + fx.tokenFor(admin))
                        .header("Idempotency-Key", java.util.UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Race","amount":"20.00","category":"UTILITIES","payerId":%d,
                                 "occurredOn":"2026-12-10","splitMethod":"EQUAL",
                                 "participants":[{"userId":%d},{"userId":%d}]}""".formatted(admin, admin, member)));
            });
            go.countDown();
            int leaveStatus = leaving.join();
            int createStatus = creating.join();
            int expenses = jdbc.queryForObject("SELECT COUNT(*) FROM expense WHERE room_id = ?", Integer.class, r);
            String memberStatus = jdbc.queryForObject("SELECT status FROM room_member WHERE room_id = ? AND user_id = ?",
                    String.class, r, member);
            if (createStatus == 200) {
                assertThat(leaveStatus).as("iteration %d", i).isEqualTo(409);
                assertThat(expenses).isEqualTo(1);
                assertThat(memberStatus).isEqualTo("ACTIVE");
            } else {
                assertThat(createStatus).as("iteration %d", i).isEqualTo(400);
                assertThat(leaveStatus).isEqualTo(200);
                assertThat(expenses).isZero();
                assertThat(memberStatus).isEqualTo("LEFT");
            }
        }
    }

    @Test
    void review_reporterLeftViaLeave_adminAccepts() throws Exception {
        String reporter = fx.tokenFor(b);
        String adminToken = fx.tokenFor(a);
        String created = mvc.perform(post("/api/rooms/" + room + "/repairs").header("Authorization", "Bearer " + reporter)
                        .header("Idempotency-Key", java.util.UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Leaking tap\",\"location\":\"Bathroom\",\"description\":\"Drips\",\"photoAttachmentIds\":[]}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long id = ((Number) com.jayway.jsonpath.JsonPath.read(created, "$.data.id")).longValue();
        String from = "SUBMITTED";
        for (String to : List.of("ACCEPTED", "IN_PROGRESS", "REVIEW")) {
            repairStatus(adminToken, id, from, to).andExpect(status().isOk());
            from = to;
        }
        leave(b).andExpect(status().isOk());
        repairStatus(adminToken, id, "REVIEW", "DONE").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"));
        repairStatus(reporter, id, "REVIEW", "DONE").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    private org.springframework.test.web.servlet.ResultActions repairStatus(String token, long id, String from, String to)
            throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/repairs/" + id + "/status")
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"expectedStatus\":\"%s\",\"toStatus\":\"%s\",\"note\":null}".formatted(from, to)));
    }

    private int call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request) {
        try {
            return mvc.perform(request).andReturn().getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }
}

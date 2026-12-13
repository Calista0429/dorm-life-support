package com.tongshe.ledger;

import com.jayway.jsonpath.JsonPath;
import com.tongshe.support.DesignSample;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Q13 repair to-dos and Q14 merged activity on the overview. Lin is ADMIN; Zhou, Chen and Xu are members. */
@Import({Fixtures.class, DesignSample.class})
class OverviewRepairsTest extends IntegrationTest {

    @Autowired
    DesignSample s;
    @Autowired
    Fixtures fx;

    @BeforeEach
    void setUp() {
        s.members();
    }

    ResultActions overview(long user) throws Exception {
        return mvc.perform(s.getAs(user, DesignSample.path(s.room, "/overview")));
    }

    long report(long user, String title) throws Exception {
        String body = mvc.perform(post(DesignSample.path(s.room, "/repairs"))
                        .header("Authorization", "Bearer " + fx.tokenFor(user))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"%s\",\"location\":\"Bathroom\",\"description\":\"Broken.\",\"photoAttachmentIds\":[]}"
                                .formatted(title)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.data.id")).longValue();
    }

    void setStatus(long id, String status, Instant updatedAt) {
        jdbc.update("UPDATE repair_ticket SET status = ?, updated_at = ? WHERE id = ?", status,
                Timestamp.from(updatedAt), id);
    }

    @Test
    void overview_reviewTaskForReporter() throws Exception {
        long id = report(s.zhou, "Leaking tap");
        setStatus(id, "REVIEW", clock.instant());
        overview(s.zhou).andExpect(jsonPath("$.data.repairTasks.length()").value(1))
                .andExpect(jsonPath("$.data.repairTasks[0].repairId").value(id))
                .andExpect(jsonPath("$.data.repairTasks[0].title").value("Leaking tap"))
                .andExpect(jsonPath("$.data.repairTasks[0].status").value("REVIEW"))
                .andExpect(jsonPath("$.data.repairTasks[0].kind").value("REVIEW"));
    }

    @Test
    void overview_reviewTask_goesToAdminWhenReporterLeft() throws Exception {
        long id = report(s.zhou, "Leaking tap");
        setStatus(id, "REVIEW", clock.instant());
        jdbc.update("UPDATE room_member SET status = 'LEFT' WHERE user_id = ?", s.zhou);
        overview(s.lin).andExpect(jsonPath("$.data.repairTasks.length()").value(1))
                .andExpect(jsonPath("$.data.repairTasks[0].repairId").value(id))
                .andExpect(jsonPath("$.data.repairTasks[0].kind").value("REVIEW"));
        overview(s.chen).andExpect(jsonPath("$.data.repairTasks.length()").value(0));
    }

    @Test
    void overview_noReviewTaskForOtherMembers() throws Exception {
        long id = report(s.zhou, "Leaking tap");
        setStatus(id, "REVIEW", clock.instant());
        // The reporter is still active, so the admin and other members get no to-do.
        overview(s.lin).andExpect(jsonPath("$.data.repairTasks.length()").value(0));
        overview(s.chen).andExpect(jsonPath("$.data.repairTasks.length()").value(0));
    }

    @Test
    void overview_followTasksForMyOpenTickets() throws Exception {
        long submitted = report(s.zhou, "Submitted one");
        long progress = report(s.zhou, "Progress one");
        long done = report(s.zhou, "Done one");
        long cancelled = report(s.zhou, "Cancelled one");
        report(s.chen, "Not mine");
        setStatus(progress, "IN_PROGRESS", clock.instant());
        setStatus(done, "DONE", clock.instant());
        setStatus(cancelled, "CANCELLED", clock.instant());
        overview(s.zhou).andExpect(jsonPath("$.data.repairTasks.length()").value(2))
                .andExpect(jsonPath("$.data.repairTasks[?(@.repairId == " + submitted + ")].kind").value("FOLLOW"))
                .andExpect(jsonPath("$.data.repairTasks[?(@.repairId == " + progress + ")].status").value("IN_PROGRESS"));
    }

    @Test
    void overview_reviewBeforeFollow() throws Exception {
        long follow = report(s.zhou, "Follow me");
        long review = report(s.zhou, "Review me");
        setStatus(follow, "ACCEPTED", clock.instant().plusSeconds(60));
        setStatus(review, "REVIEW", clock.instant());
        overview(s.zhou).andExpect(jsonPath("$.data.repairTasks.length()").value(2))
                .andExpect(jsonPath("$.data.repairTasks[0].repairId").value(review))
                .andExpect(jsonPath("$.data.repairTasks[0].kind").value("REVIEW"))
                .andExpect(jsonPath("$.data.repairTasks[1].repairId").value(follow))
                .andExpect(jsonPath("$.data.repairTasks[1].kind").value("FOLLOW"));
    }

    @Test
    void overview_tasksCappedAt4PerGroupNewestFirst() throws Exception {
        for (int i = 0; i < 6; i++) {
            long id = report(s.zhou, "Follow " + i);
            setStatus(id, "SUBMITTED", clock.instant().plusSeconds(i));
        }
        overview(s.zhou).andExpect(jsonPath("$.data.repairTasks.length()").value(4))
                .andExpect(jsonPath("$.data.repairTasks[0].title").value("Follow 5"))
                .andExpect(jsonPath("$.data.repairTasks[3].title").value("Follow 2"));
    }

    @Test
    void overview_activityMergesRepairUpdatesByTime() throws Exception {
        clock.setInstant(Instant.parse("2026-12-10T01:00:00Z"));
        s.create(s.zhou, s.zhou, "Electricity", "100.00", "UTILITIES", LocalDate.of(2026, 12, 10), s.everyone());
        clock.setInstant(Instant.parse("2026-12-10T02:00:00Z"));
        long repair = report(s.chen, "Leaking tap");
        clock.setInstant(Instant.parse("2026-12-10T03:00:00Z"));
        s.create(s.zhou, s.zhou, "Water", "50.00", "UTILITIES", LocalDate.of(2026, 12, 10), s.everyone());

        overview(s.lin).andExpect(jsonPath("$.data.activity.length()").value(3))
                .andExpect(jsonPath("$.data.activity[0].type").value("CREATED"))
                .andExpect(jsonPath("$.data.activity[0].expenseTitle").value("Water"))
                .andExpect(jsonPath("$.data.activity[0].repairId").doesNotExist())
                .andExpect(jsonPath("$.data.activity[1].type").value("REPAIR_UPDATE"))
                .andExpect(jsonPath("$.data.activity[1].actorName").value("Chen Yi"))
                .andExpect(jsonPath("$.data.activity[1].expenseId").doesNotExist())
                .andExpect(jsonPath("$.data.activity[1].expenseTitle").doesNotExist())
                .andExpect(jsonPath("$.data.activity[1].repairId").value(repair))
                .andExpect(jsonPath("$.data.activity[1].repairTitle").value("Leaking tap"))
                .andExpect(jsonPath("$.data.activity[1].payload.fromStatus").doesNotExist())
                .andExpect(jsonPath("$.data.activity[1].payload.toStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.activity[1].payload.note").doesNotExist())
                .andExpect(jsonPath("$.data.activity[2].expenseTitle").value("Electricity"));
    }

    @Test
    void overview_activityCappedAt10() throws Exception {
        for (int i = 0; i < 8; i++) {
            clock.setInstant(Instant.parse("2026-12-10T02:00:00Z").plusSeconds(i * 120L));
            s.create(s.zhou, s.zhou, "Bill " + i, "10.00", "OTHER", LocalDate.of(2026, 12, 10), s.everyone());
            clock.setInstant(Instant.parse("2026-12-10T02:00:00Z").plusSeconds(i * 120L + 60));
            report(s.chen, "Repair " + i);
        }
        overview(s.lin).andExpect(jsonPath("$.data.activity.length()").value(10))
                .andExpect(jsonPath("$.data.activity[0].repairTitle").value("Repair 7"))
                .andExpect(jsonPath("$.data.activity[1].expenseTitle").value("Bill 7"))
                .andExpect(jsonPath("$.data.activity[9].expenseTitle").value("Bill 3"));
    }
}

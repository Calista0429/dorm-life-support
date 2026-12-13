package com.tongshe.repair;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RepairNotesPhotosTest extends RepairTestBase {

    ResultActions note(String token, long id, String key, String note) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/repairs/" + id + "/notes")
                .header("Authorization", "Bearer " + token).header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"" + note + "\"}"));
    }

    ResultActions assignee(String token, long id, String json) throws Exception {
        return mvc.perform(put("/api/rooms/" + room + "/repairs/" + id + "/assignee")
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(json));
    }

    ResultActions photo(String token, long id, long attachmentId) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/repairs/" + id + "/photos")
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"attachmentId\":" + attachmentId + "}"));
    }

    @Test
    void note_appendsUpdateWithNullStatuses() throws Exception {
        long id = createRepairId(zhouToken);
        note(chenToken, id, UUID.randomUUID().toString(), "Plumber coming Friday").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updates[0].note").value("Plumber coming Friday"))
                .andExpect(jsonPath("$.data.updates[0].actorName").value("Chen"))
                .andExpect(jsonPath("$.data.updates[0].fromStatus").doesNotExist())
                .andExpect(jsonPath("$.data.updates[0].toStatus").doesNotExist());
        note(chenToken, id, UUID.randomUUID().toString(), " ").andExpect(status().isBadRequest());
    }

    @Test
    void note_sameKeyTwice_oneRow() throws Exception {
        long id = createRepairId(zhouToken);
        String key = UUID.randomUUID().toString();
        note(chenToken, id, key, "Once").andExpect(status().isOk());
        note(chenToken, id, key, "Once").andExpect(status().isOk());
        assertThat(updateCount(id)).isEqualTo(2);
    }

    @Test
    void note_onClosedTicket_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        setStatus(id, "CANCELLED", Instant.parse("2026-12-10T02:00:00Z"), Instant.parse("2026-12-10T02:00:00Z"));
        note(chenToken, id, UUID.randomUUID().toString(), "Late").andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void assignee_setAndClear_noTimelineRow() throws Exception {
        long id = createRepairId(zhouToken);
        int before = updateCount(id);
        assignee(chenToken, id, "{\"name\":\" Master Wang \",\"phone\":\"13800000000\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeName").value("Master Wang"))
                .andExpect(jsonPath("$.data.assigneePhone").value("13800000000"));
        assignee(chenToken, id, "{\"name\":\"\",\"phone\":null}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.assigneeName").doesNotExist())
                .andExpect(jsonPath("$.data.assigneePhone").doesNotExist());
        assertThat(updateCount(id)).isEqualTo(before);
    }

    @Test
    void assignee_tooLong_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        assignee(chenToken, id, "{\"name\":\"" + "x".repeat(21) + "\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        assignee(chenToken, id, "{\"phone\":\"" + "1".repeat(21) + "\"}").andExpect(status().isBadRequest());
    }

    @Test
    void photo_add_thenSeventhRejected() throws Exception {
        long id = createRepairId(zhouToken);
        for (int i = 0; i < 6; i++) {
            photo(chenToken, id, upload(room, chenToken, "p" + i + ".png", "image/png", PNG)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.photos.length()").value(i + 1));
        }
        photo(chenToken, id, upload(room, chenToken, "p7.png", "image/png", PNG)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("A ticket can have at most 6 photos"));
    }

    @Test
    void photo_duplicate_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        long att = upload(room, chenToken, "a.jpg", "image/jpeg", JPG);
        photo(chenToken, id, att).andExpect(status().isOk());
        photo(chenToken, id, att).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void photo_pdf_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        long att = upload(room, chenToken, "a.pdf", "application/pdf", PDF);
        photo(chenToken, id, att).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("FILE_TYPE_NOT_ALLOWED"));
    }

    @Test
    void photo_onDoneTicket_rejected() throws Exception {
        long id = createRepairId(zhouToken);
        Instant t = Instant.parse("2026-12-10T02:00:00Z");
        setStatus(id, "DONE", t, t);
        photo(chenToken, id, upload(room, chenToken, "a.png", "image/png", PNG)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void updatedAtBumpsOnEveryWrite() throws Exception {
        long id = createRepairId(zhouToken);
        Instant t0 = clock.instant();
        clock.setInstant(t0.plusSeconds(60));
        note(chenToken, id, UUID.randomUUID().toString(), "n").andExpect(status().isOk());
        assertThat(updatedAt(id)).isEqualTo(t0.plusSeconds(60));
        clock.setInstant(t0.plusSeconds(120));
        assignee(chenToken, id, "{\"name\":\"Wang\"}").andExpect(status().isOk());
        assertThat(updatedAt(id)).isEqualTo(t0.plusSeconds(120));
        clock.setInstant(t0.plusSeconds(180));
        photo(chenToken, id, upload(room, chenToken, "a.png", "image/png", PNG)).andExpect(status().isOk());
        assertThat(updatedAt(id)).isEqualTo(t0.plusSeconds(180));
        clock.setInstant(t0.plusSeconds(240));
        postStatus(chenToken, id, "SUBMITTED", "ACCEPTED", null).andExpect(status().isOk());
        assertThat(updatedAt(id)).isEqualTo(t0.plusSeconds(240));
    }

    private Instant updatedAt(long id) {
        return jdbc.queryForObject("SELECT updated_at FROM repair_ticket WHERE id = ?", Timestamp.class, id).toInstant();
    }
}

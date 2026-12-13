package com.tongshe.repair;

import com.tongshe.pojo.enums.Role;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RepairCreateTest extends RepairTestBase {

    @Test
    void create_returnsSubmittedTicketWithCodeAndTimeline() throws Exception {
        createRepair(zhouToken, repairBody()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("R-202612-001"))
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.title").value("Leaking tap"))
                .andExpect(jsonPath("$.data.reporter.id").value(zhou))
                .andExpect(jsonPath("$.data.reporter.name").value("Zhou"))
                .andExpect(jsonPath("$.data.closedAt").doesNotExist())
                .andExpect(jsonPath("$.data.updates.length()").value(1))
                .andExpect(jsonPath("$.data.updates[0].fromStatus").doesNotExist())
                .andExpect(jsonPath("$.data.updates[0].toStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.updates[0].actorName").value("Zhou"))
                .andExpect(jsonPath("$.data.updates[0].note").doesNotExist())
                .andExpect(jsonPath("$.data.linkedExpenses.length()").value(0))
                .andExpect(jsonPath("$.data.permissions.canAdvance").value(true))
                .andExpect(jsonPath("$.data.permissions.canWithdraw").value(true));
    }

    @Test
    void create_secondTicketSameMonth_increments() throws Exception {
        createRepair(zhouToken, repairBody()).andExpect(status().isOk());
        createRepair(chenToken, repairBody("Broken lamp", "Bulb is out.", "[]"))
                .andExpect(jsonPath("$.data.code").value("R-202612-002"));
    }

    @Test
    void create_codeUsesRoomTimezoneMonth() throws Exception {
        // 2026-11-30T16:30Z is already 1 December in Asia/Shanghai.
        clock.setInstant(Instant.parse("2026-11-30T16:30:00Z"));
        createRepair(zhouToken, repairBody()).andExpect(jsonPath("$.data.code").value("R-202612-001"));
    }

    @Test
    void create_sameIdempotencyKeyTwice_oneTicket() throws Exception {
        String key = UUID.randomUUID().toString();
        createRepair(room, zhouToken, key, repairBody()).andExpect(status().isOk());
        createRepair(room, zhouToken, key, repairBody()).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("R-202612-001"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM repair_ticket", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM repair_update", Integer.class)).isEqualTo(1);
    }

    @Test
    void create_missingIdempotencyKey_400() throws Exception {
        createRepair(room, zhouToken, null, repairBody()).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM repair_ticket", Integer.class)).isZero();
    }

    @Test
    void create_withTwoPngPhotos_detailListsThem() throws Exception {
        long a = upload(room, zhouToken, "a.png", "image/png", PNG);
        long b = upload(room, zhouToken, "b.jpg", "image/jpeg", JPG);
        String body = repairBody("Leaking tap", "Drips.", "[" + a + "," + b + "]");
        createRepair(zhouToken, body).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.photos.length()").value(2))
                .andExpect(jsonPath("$.data.photos[0].id").value(a))
                .andExpect(jsonPath("$.data.photos[0].contentType").value("image/png"))
                .andExpect(jsonPath("$.data.photos[1].id").value(b))
                .andExpect(jsonPath("$.data.photos[0].url").doesNotExist());
        long id = jdbc.queryForObject("SELECT id FROM repair_ticket", Long.class);
        getRepair(chenToken, id).andExpect(jsonPath("$.data.photos.length()").value(2));
    }

    @Test
    void create_sevenPhotos_rejected() throws Exception {
        StringBuilder ids = new StringBuilder("[");
        for (int i = 0; i < 7; i++) {
            ids.append(i > 0 ? "," : "").append(upload(room, zhouToken, "p" + i + ".png", "image/png", PNG));
        }
        createRepair(zhouToken, repairBody("Leaking tap", "Drips.", ids.append("]").toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("A ticket can have at most 6 photos"));
    }

    @Test
    void create_duplicatePhotoIds_rejected() throws Exception {
        long a = upload(room, zhouToken, "a.png", "image/png", PNG);
        createRepair(zhouToken, repairBody("Leaking tap", "Drips.", "[" + a + "," + a + "]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_pdfPhoto_rejected() throws Exception {
        long pdf = upload(room, zhouToken, "x.pdf", "application/pdf", PDF);
        createRepair(zhouToken, repairBody("Leaking tap", "Drips.", "[" + pdf + "]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("FILE_TYPE_NOT_ALLOWED"))
                .andExpect(jsonPath("$.msg").value("Photos must be JPG or PNG"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM repair_ticket", Integer.class)).isZero();
    }

    @Test
    void create_photoFromOtherRoom_rejected() throws Exception {
        long other = fx.room();
        long outsider = fx.user("Wu", "wu");
        fx.member(other, outsider, Role.MEMBER);
        long foreign = upload(other, fx.tokenFor(outsider), "a.png", "image/png", PNG);
        createRepair(zhouToken, repairBody("Leaking tap", "Drips.", "[" + foreign + "]"))
                .andExpect(status().isNotFound());
    }

    @Test
    void create_titleTooLong_rejected() throws Exception {
        createRepair(zhouToken, repairBody("x".repeat(41), "Drips.", "[]")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_descriptionBlank_rejected() throws Exception {
        createRepair(zhouToken, repairBody("Leaking tap", "   ", "[]")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_trimsFields() throws Exception {
        createRepair(zhouToken, repairBody("  Leaking tap  ", " Drips. ", "[]"))
                .andExpect(jsonPath("$.data.title").value("Leaking tap"))
                .andExpect(jsonPath("$.data.description").value("Drips."));
    }

    @Test
    void detail_otherRoom_forbidden() throws Exception {
        long id = createRepairId(zhouToken);
        long other = fx.room();
        long outsider = fx.user("Wu", "wu");
        fx.member(other, outsider, Role.MEMBER);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/rooms/" + room + "/repairs/" + id)
                        .header("Authorization", "Bearer " + fx.tokenFor(outsider)))
                .andExpect(status().isForbidden());
        // And a ticket of another room is not visible through one's own room.
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .get("/api/rooms/" + other + "/repairs/" + id)
                        .header("Authorization", "Bearer " + fx.tokenFor(outsider)))
                .andExpect(status().isNotFound());
    }

    @Test
    void detail_unknownId_404() throws Exception {
        getRepair(zhouToken, 9999).andExpect(status().isNotFound());
    }
}

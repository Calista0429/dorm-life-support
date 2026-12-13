package com.tongshe.repair;

import com.jayway.jsonpath.JsonPath;
import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** A room with an admin (Lin), a member (Zhou) and a second member (Chen), plus helpers for repair requests. */
@Import(Fixtures.class)
abstract class RepairTestBase extends IntegrationTest {

    static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
    static final byte[] JPG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0};
    static final byte[] PDF = "%PDF-1.4 hi".getBytes(java.nio.charset.StandardCharsets.US_ASCII);

    @Autowired
    Fixtures fx;

    long room;
    long lin;
    long zhou;
    long chen;
    String linToken;
    String zhouToken;
    String chenToken;

    @BeforeEach
    void setUpRoom() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        chen = fx.user("Chen", "chen");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        linToken = fx.tokenFor(lin);
        zhouToken = fx.tokenFor(zhou);
        chenToken = fx.tokenFor(chen);
    }

    String repairBody(String title, String description, String photoIds) {
        return """
                {"title":"%s","location":"Bathroom","description":"%s","photoAttachmentIds":%s}"""
                .formatted(title, description, photoIds);
    }

    String repairBody() {
        return repairBody("Leaking tap", "The cold tap drips all night.", "[]");
    }

    ResultActions createRepair(long roomId, String token, String key, String json) throws Exception {
        var req = post("/api/rooms/" + roomId + "/repairs").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(json);
        if (key != null) {
            req.header("Idempotency-Key", key);
        }
        return mvc.perform(req);
    }

    ResultActions createRepair(String token, String json) throws Exception {
        return createRepair(room, token, UUID.randomUUID().toString(), json);
    }

    long createRepairId(String token) throws Exception {
        String body = createRepair(token, repairBody()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.data.id")).longValue();
    }

    ResultActions getRepair(String token, long id) throws Exception {
        return mvc.perform(get("/api/rooms/" + room + "/repairs/" + id).header("Authorization", "Bearer " + token));
    }

    ResultActions getBoard(String token) throws Exception {
        return mvc.perform(get("/api/rooms/" + room + "/repairs").header("Authorization", "Bearer " + token));
    }

    long upload(long roomId, String token, String name, String type, byte[] bytes) throws Exception {
        String body = mvc.perform(multipart("/api/rooms/" + roomId + "/attachments")
                        .file(new MockMultipartFile("file", name, type, bytes))
                        .header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.data.id")).longValue();
    }

    /** Sets a ticket's status (and closed_at for closed ones) directly, bypassing the status endpoint. */
    void setStatus(long repairId, String status, Instant updatedAt, Instant closedAt) {
        jdbc.update("UPDATE repair_ticket SET status = ?, updated_at = ?, closed_at = ? WHERE id = ?", status,
                Timestamp.from(updatedAt), closedAt == null ? null : Timestamp.from(closedAt), repairId);
    }

    ResultActions postStatus(String token, long id, String expected, String to, String note) throws Exception {
        String noteJson = note == null ? "null" : "\"" + note + "\"";
        return mvc.perform(post("/api/rooms/" + room + "/repairs/" + id + "/status")
                .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"expectedStatus\":\"%s\",\"toStatus\":\"%s\",\"note\":%s}".formatted(expected, to, noteJson)));
    }

    /** Moves a fresh ticket to {@code status} by walking the real endpoint (reporter or admin as needed). */
    void walkTo(long id, String... path) throws Exception {
        String from = "SUBMITTED";
        for (String to : path) {
            postStatus(linToken, id, from, to, null).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
            from = to;
        }
    }

    int updateCount(long repairId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM repair_update WHERE repair_id = ?", Integer.class, repairId);
    }
}

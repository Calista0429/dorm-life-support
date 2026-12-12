package com.tongshe.attachment;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.InMemoryObjectStorage;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class AttachmentControllerTest extends IntegrationTest {

    static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
    static final byte[] PDF = "%PDF-1.4 hi".getBytes(StandardCharsets.US_ASCII);

    @Autowired
    Fixtures fx;
    @Autowired
    InMemoryObjectStorage storage;

    long room;
    long user;
    String token;

    @BeforeEach
    void setUp() {
        storage.clear();
        room = fx.room();
        user = fx.user("Lin", "lin");
        fx.member(room, user, Role.MEMBER);
        token = fx.tokenFor(user);
    }

    private String upload(long roomId, String tok, String name, String declaredType, byte[] bytes) throws Exception {
        return mvc.perform(multipart("/api/rooms/" + roomId + "/attachments")
                        .file(new MockMultipartFile("file", name, declaredType, bytes))
                        .header("Authorization", "Bearer " + tok))
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void upload_png_storesPrivateObject_returnsVO() throws Exception {
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "..\\sub/dir/receipt.png", "text/plain", PNG))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fileName").value("receipt.png"))
                .andExpect(jsonPath("$.data.contentType").value("image/png"))
                .andExpect(jsonPath("$.data.size").value(PNG.length));

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM attachment");
        String key = (String) row.get("object_key");
        assertThat(key).matches("rooms/" + room + "/2026/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png");
        assertThat(row.get("room_id")).isEqualTo(room);
        assertThat(row.get("uploaded_by")).isEqualTo(user);
        assertThat(row.get("content_type")).isEqualTo("image/png");
        assertThat(((Number) row.get("size")).longValue()).isEqualTo(PNG.length);
        assertThat(storage.get(key)).isEqualTo(PNG);
        assertThat(storage.contentType(key)).isEqualTo("image/png");
    }

    @Test
    void upload_year_followsRoomTimezone() throws Exception {
        // 2026-12-31T20:00Z is already 2027 in Asia/Shanghai
        clock.setInstant(Instant.parse("2026-12-31T20:00:00Z"));
        upload(room, fx.tokenFor(user), "a.pdf", "application/pdf", PDF);
        String key = jdbc.queryForObject("SELECT object_key FROM attachment", String.class);
        assertThat(key).startsWith("rooms/" + room + "/2027/").endsWith(".pdf");
    }

    @Test
    void upload_longFileName_cappedAt200() throws Exception {
        upload(room, token, "x".repeat(300) + ".png", "image/png", PNG);
        assertThat(jdbc.queryForObject("SELECT file_name FROM attachment", String.class)).hasSize(200);
    }

    @Test
    void upload_textDisguisedAsJpg_rejectedFileType() throws Exception {
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "a.jpg", "image/jpeg", "hello".getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("FILE_TYPE_NOT_ALLOWED"));
        assertThat(storage.count()).isZero();
    }

    @Test
    void upload_over10MB_rejectedTooLarge() throws Exception {
        byte[] big = new byte[10_485_761];
        System.arraycopy(PNG, 0, big, 0, PNG.length);
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "big.png", "image/png", big))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("FILE_TOO_LARGE"));
        assertThat(storage.count()).isZero();
    }

    @Test
    void upload_exactly10MB_accepted() throws Exception {
        byte[] max = new byte[10_485_760];
        System.arraycopy(PNG, 0, max, 0, PNG.length);
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "max.png", "image/png", max))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void upload_emptyOrMissingFile_validation() throws Exception {
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "a.png", "image/png", new byte[0]))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        mvc.perform(multipart("/api/rooms/" + room + "/attachments").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void upload_nonMember_forbidden() throws Exception {
        long stranger = fx.user("Stranger", "stranger");
        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "a.png", "image/png", PNG))
                        .header("Authorization", "Bearer " + fx.tokenFor(stranger)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void getUrl_member_returnsPresignedUrlValid10Min() throws Exception {
        upload(room, token, "电费 收据.png", "image/png", PNG);
        long id = jdbc.queryForObject("SELECT id FROM attachment", Long.class);
        String key = jdbc.queryForObject("SELECT object_key FROM attachment", String.class);

        mvc.perform(get("/api/rooms/" + room + "/attachments/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(id))
                .andExpect(jsonPath("$.data.fileName").value("电费 收据.png"))
                .andExpect(jsonPath("$.data.expiresAt").value("2026-12-10T01:10:00Z"))
                .andExpect(jsonPath("$.data.url").value(
                        storage.presignGet(key, java.time.Duration.ofMinutes(10), "电费 收据.png").toString()));
    }

    @Test
    void getUrl_otherRoomsAttachment_404() throws Exception {
        upload(room, token, "a.png", "image/png", PNG);
        long id = jdbc.queryForObject("SELECT id FROM attachment", Long.class);
        long otherRoom = fx.room();
        fx.member(otherRoom, user, Role.MEMBER);

        mvc.perform(get("/api/rooms/" + otherRoom + "/attachments/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
        mvc.perform(get("/api/rooms/" + room + "/attachments/999999").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }
}

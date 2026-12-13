package com.tongshe.room;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class InviteFlowTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private static String body(String name, String account, String password) {
        return "{\"name\":\"" + name + "\",\"account\":\"" + account + "\",\"password\":\"" + password + "\"}";
    }

    private long roomWithAdmin() {
        long room = fx.room();
        fx.member(room, fx.user("Admin", "admin1"), Role.ADMIN);
        return room;
    }

    private String adminToken() {
        return fx.tokenFor(jdbc.queryForObject("SELECT id FROM `user` WHERE account = 'admin1'", Long.class));
    }

    private String createCode(long room) throws Exception {
        String json = mvc.perform(post("/api/rooms/" + room + "/invites").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return com.jayway.jsonpath.JsonPath.read(json, "$.data.code");
    }

    @Test
    void createInvite_member_forbidden() throws Exception {
        long room = roomWithAdmin();
        long member = fx.user("Lin", "lin");
        fx.member(room, member, Role.MEMBER);
        mvc.perform(post("/api/rooms/" + room + "/invites").header("Authorization", bearer(fx.tokenFor(member))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void createInvite_admin_returnsSixCharCodeFromAlphabet() throws Exception {
        long room = roomWithAdmin();
        mvc.perform(post("/api/rooms/" + room + "/invites").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value(org.hamcrest.Matchers.matchesPattern("^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$")))
                .andExpect(jsonPath("$.data.expiresAt").value("2026-12-17T01:00:00Z"));
        mvc.perform(get("/api/rooms/" + room + "/invites/current").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.expiresAt").value("2026-12-17T01:00:00Z"));
    }

    @Test
    void currentInvite_none_returnsNull() throws Exception {
        long room = roomWithAdmin();
        mvc.perform(get("/api/rooms/" + room + "/invites/current").header("Authorization", bearer(adminToken())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    void createInvite_revokesPrevious() throws Exception {
        long room = roomWithAdmin();
        String first = createCode(room);
        String second = createCode(room);
        assertThat(second).isNotEqualTo(first);
        mvc.perform(get("/api/invites/" + first))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVITE_INVALID"))
                .andExpect(jsonPath("$.msg").value("This invite code is invalid or has expired."));
        mvc.perform(get("/api/invites/" + second)).andExpect(status().isOk());
    }

    @Test
    void preview_validCode_returnsRoomAdminAndCount() throws Exception {
        long room = roomWithAdmin();
        fx.member(room, fx.user("Lin", "lin"), Role.MEMBER);
        String code = fx.invite(room);
        mvc.perform(get("/api/invites/" + code))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roomId").value(room))
                .andExpect(jsonPath("$.data.building").value("B3"))
                .andExpect(jsonPath("$.data.roomNo").value("402"))
                .andExpect(jsonPath("$.data.adminName").value("Admin"))
                .andExpect(jsonPath("$.data.memberCount").value(2));
    }

    @Test
    void preview_expiredCode_invalid() throws Exception {
        long room = roomWithAdmin();
        String code = fx.invite(room);
        clock.setInstant(DEFAULT_NOW.plus(Duration.ofDays(7)).plusSeconds(1));
        mvc.perform(get("/api/invites/" + code))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVITE_INVALID"));
    }

    @Test
    void preview_unknownCode_invalid() throws Exception {
        mvc.perform(get("/api/invites/ZZZZZZ"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVITE_INVALID"));
    }

    @Test
    void join_withoutToken_registersAndReturnsToken() throws Exception {
        long room = roomWithAdmin();
        String code = fx.invite(room);
        String json = mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("  Wei  ", " wei01 ", "password123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roomId").value(room))
                .andExpect(jsonPath("$.data.user.name").value("Wei"))
                .andExpect(jsonPath("$.data.user.account").value("wei01"))
                .andReturn().getResponse().getContentAsString();
        String token = com.jayway.jsonpath.JsonPath.read(json, "$.data.token");

        assertThat(jdbc.queryForObject(
                "SELECT m.role FROM room_member m JOIN `user` u ON u.id = m.user_id WHERE u.account = 'wei01' AND m.room_id = ?",
                String.class, room)).isEqualTo("MEMBER");
        assertThat(jdbc.queryForObject("SELECT password_hash FROM `user` WHERE account = 'wei01'", String.class))
                .startsWith("$2");
        mvc.perform(get("/api/me").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rooms[0].roomId").value(room))
                .andExpect(jsonPath("$.data.rooms[0].role").value("MEMBER"));
    }

    @Test
    void join_withoutToken_missingFields_400Validation() throws Exception {
        String code = fx.invite(roomWithAdmin());
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        mvc.perform(post("/api/invites/" + code + "/join"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void join_withoutToken_badAccount_400() throws Exception {
        String code = fx.invite(roomWithAdmin());
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Wei", "we i!", "password123")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void join_invalidCode_400() throws Exception {
        mvc.perform(post("/api/invites/NOPE22/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Wei", "wei01", "password123")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVITE_INVALID"));
    }

    @Test
    void join_accountTaken_409() throws Exception {
        String code = fx.invite(roomWithAdmin());
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Other", "admin1", "password123")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_TAKEN"));
    }

    @Test
    void join_withToken_addsExistingUser() throws Exception {
        long room = roomWithAdmin();
        String code = fx.invite(room);
        long lin = fx.user("Lin", "lin");
        mvc.perform(post("/api/invites/" + code + "/join").header("Authorization", bearer(fx.tokenFor(lin)))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"ignored\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.roomId").value(room))
                .andExpect(jsonPath("$.data.user.id").value(lin))
                .andExpect(jsonPath("$.data.user.name").value("Lin"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room_member WHERE room_id = ? AND user_id = ? AND status = 'ACTIVE'",
                Integer.class, room, lin)).isEqualTo(1);
    }

    @Test
    void join_leftMember_reactivated() throws Exception {
        long room = roomWithAdmin();
        String code = fx.invite(room);
        long lin = fx.user("Lin", "lin");
        fx.member(room, lin, Role.ADMIN, "LEFT");
        mvc.perform(post("/api/invites/" + code + "/join").header("Authorization", bearer(fx.tokenFor(lin))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT role FROM room_member WHERE room_id = ? AND user_id = ? AND status = 'ACTIVE'",
                String.class, room, lin)).isEqualTo("MEMBER");
    }

    @Test
    void join_alreadyMember_409AlreadyMember() throws Exception {
        long room = roomWithAdmin();
        String code = fx.invite(room);
        long lin = fx.user("Lin", "lin");
        fx.member(room, lin, Role.MEMBER);
        mvc.perform(post("/api/invites/" + code + "/join").header("Authorization", bearer(fx.tokenFor(lin))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("ALREADY_MEMBER"));
    }

    @Test
    void join_passwordTooShort_400() throws Exception {
        String code = fx.invite(roomWithAdmin());
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Wei", "wei01", "1234567")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void join_passwordOver72Bytes_400ValidationNotA500() throws Exception {
        String code = fx.invite(roomWithAdmin());
        String cjk = "密".repeat(25); // 25 characters but 75 UTF-8 bytes, over BCrypt's 72-byte limit
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Wei", "wei01", cjk)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("password must be at most 72 bytes."));
    }

    @Test
    void join_passwordExactly72Bytes_accepted() throws Exception {
        String code = fx.invite(roomWithAdmin());
        mvc.perform(post("/api/invites/" + code + "/join").contentType(MediaType.APPLICATION_JSON)
                        .content(body("Wei", "wei01", "密".repeat(24))))
                .andExpect(status().isOk());
    }
}

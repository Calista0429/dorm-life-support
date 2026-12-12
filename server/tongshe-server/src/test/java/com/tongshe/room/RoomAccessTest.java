package com.tongshe.room;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class RoomAccessTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    @Test
    void roomGuard_nonMember_forbidden() throws Exception {
        long room = fx.room();
        long stranger = fx.user("Stranger", "stranger");
        mvc.perform(get("/api/rooms/" + room).header("Authorization", "Bearer " + fx.tokenFor(stranger)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void roomGuard_noToken_unauthorized() throws Exception {
        long room = fx.room();
        mvc.perform(get("/api/rooms/" + room))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
    }

    @Test
    void roomGuard_nonNumericRoomId_notFound() throws Exception {
        long user = fx.user("Lin", "lin");
        mvc.perform(get("/api/rooms/abc").header("Authorization", "Bearer " + fx.tokenFor(user)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
    }

    @Test
    void roomGuard_leftMember_forbidden() throws Exception {
        long room = fx.room();
        long lin = fx.user("Lin", "lin");
        fx.member(room, lin, Role.MEMBER);
        String token = fx.tokenFor(lin);
        jdbc.update("UPDATE room_member SET status = 'LEFT' WHERE room_id = ? AND user_id = ?", room, lin);
        mvc.perform(get("/api/rooms/" + room).header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
        mvc.perform(get("/api/rooms/" + room + "/invites/current").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void getRoom_member_returnsActiveMembersOrderedByJoin() throws Exception {
        long room = fx.room();
        long admin = fx.user("Admin", "admin1");
        long second = fx.user("Second", "second");
        long left = fx.user("Gone", "gone");
        fx.member(room, second, Role.MEMBER);
        fx.member(room, admin, Role.ADMIN);
        fx.member(room, left, Role.MEMBER, "LEFT");
        jdbc.update("UPDATE room_member SET joined_at = ? WHERE user_id = ?", java.sql.Timestamp.from(DEFAULT_NOW.plusSeconds(60)), second);

        mvc.perform(get("/api/rooms/" + room).header("Authorization", "Bearer " + fx.tokenFor(second)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(room))
                .andExpect(jsonPath("$.data.apartment").value("Maple Court"))
                .andExpect(jsonPath("$.data.timezone").value("Asia/Shanghai"))
                .andExpect(jsonPath("$.data.myRole").value("MEMBER"))
                .andExpect(jsonPath("$.data.members.length()").value(2))
                .andExpect(jsonPath("$.data.members[0].userId").value(admin))
                .andExpect(jsonPath("$.data.members[0].role").value("ADMIN"))
                .andExpect(jsonPath("$.data.members[0].joinedAt").value("2026-12-10T01:00:00Z"))
                .andExpect(jsonPath("$.data.members[1].name").value("Second"));
    }
}

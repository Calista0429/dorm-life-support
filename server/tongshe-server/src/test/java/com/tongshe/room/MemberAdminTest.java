package com.tongshe.room;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class MemberAdminTest extends MemberTestBase {

    @Test
    void makeAdmin_swapsRoles() throws Exception {
        makeAdmin(a, b).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.myRole").value("MEMBER"))
                .andExpect(jsonPath("$.data.members[?(@.userId==" + b + ")].role").value("ADMIN"))
                .andExpect(jsonPath("$.data.members[?(@.userId==" + a + ")].role").value("MEMBER"));
        remove(a, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
        remove(b, c).andExpect(status().isOk());
    }

    @Test
    void makeAdmin_byMember_403() throws Exception {
        makeAdmin(b, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void makeAdmin_self_409() throws Exception {
        makeAdmin(a, a).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"));
    }

    @Test
    void makeAdmin_leftUser_404() throws Exception {
        leave(c).andExpect(status().isOk());
        makeAdmin(a, c).andExpect(status().isNotFound());
    }

    @Test
    void update_takesRoomLockBeforeExpense() throws Exception {
        long e = expense(a, a, "100.00", a, b);
        leave(c).andExpect(status().isOk()); // C leaves after the page was loaded
        String body = """
                {"version":1,"title":"Test expense","amount":"90.00","category":"UTILITIES","payerId":%d,
                 "occurredOn":"2026-12-10","splitMethod":"EQUAL","items":[],
                 "participants":[{"userId":%d},{"userId":%d},{"userId":%d}]}""".formatted(a, a, b, c);
        mvc.perform(put("/api/rooms/" + room + "/expenses/" + e)
                        .header("Authorization", "Bearer " + fx.tokenFor(a))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.msg").value("Participant Cara is not an active member of this room"));
        assertThat(jdbc.queryForObject("SELECT total_amount FROM expense WHERE id = ?", String.class, e))
                .isEqualTo("100.00");
        assertThat(jdbc.queryForObject("SELECT version FROM expense WHERE id = ?", Integer.class, e)).isEqualTo(1);
    }
}

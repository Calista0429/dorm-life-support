package com.tongshe.room;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ResetPasswordTest extends MemberTestBase {

    private ResultActions reset(long caller, long target) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/members/" + target + "/reset-password")
                .header("Authorization", "Bearer " + fx.tokenFor(caller)));
    }

    private String resetOk(long target) throws Exception {
        String body = reset(a, target).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.data.temporaryPassword");
    }

    private ResultActions login(String account, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"account\":\"" + account + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    void resetPassword_returnsWorkingTemporaryPassword() throws Exception {
        String temporary = resetOk(b);
        assertThat(temporary).hasSize(10);
        login("bob", temporary).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true));
        login("bob", "password123").andExpect(status().is4xxClientError());
        assertThat(jdbc.queryForObject("SELECT password_hash FROM `user` WHERE id = ?", String.class, b))
                .doesNotContain(temporary);
    }

    @Test
    void resetPassword_oldTokenRejected() throws Exception {
        String old = fx.tokenFor(b);
        resetOk(b);
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + old)).andExpect(status().isUnauthorized());
    }

    @Test
    void resetPassword_thenForcedChange_flow() throws Exception {
        String temporary = resetOk(b);
        String body = login("bob", temporary).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String token = JsonPath.read(body, "$.data.token");
        mvc.perform(get("/api/rooms/" + room + "/overview").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("PASSWORD_CHANGE_REQUIRED"));
        String changed = mvc.perform(put("/api/me/password").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"brand-new-pass\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String fresh = JsonPath.read(changed, "$.data.token");
        mvc.perform(get("/api/rooms/" + room + "/overview").header("Authorization", "Bearer " + fresh))
                .andExpect(status().isOk());
    }

    @Test
    void resetPassword_byMember_403() throws Exception {
        reset(b, c).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ACTION"));
    }

    @Test
    void resetPassword_self_409() throws Exception {
        reset(a, a).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("INVALID_STATE"))
                .andExpect(jsonPath("$.msg").value("Change your own password on the Account page."));
    }

    @Test
    void resetPassword_leftMember_404() throws Exception {
        leave(c).andExpect(status().isOk());
        reset(a, c).andExpect(status().isNotFound());
    }

    @Test
    void resetPassword_otherRoomUser_404() throws Exception {
        long outsider = fx.user("Dan", "dan");
        fx.member(fx.room(), outsider, com.tongshe.pojo.enums.Role.ADMIN);
        reset(a, outsider).andExpect(status().isNotFound());
    }
}

package com.tongshe.auth;

import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class PasswordChangeTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    private ResultActions change(String token, String body) throws Exception {
        return mvc.perform(put("/api/me/password").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions login(String account, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"account\":\"" + account + "\",\"password\":\"" + password + "\"}"));
    }

    @Test
    void changePassword_wrongCurrent_400() throws Exception {
        long user = fx.user("Lin", "lin");
        change(fx.tokenFor(user), "{\"currentPassword\":\"nope-nope\",\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("Current password is incorrect."));
    }

    @Test
    void changePassword_missingCurrent_400() throws Exception {
        long user = fx.user("Lin", "lin");
        change(fx.tokenFor(user), "{\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.msg").value("Current password is incorrect."));
    }

    @Test
    void changePassword_tooShort_400() throws Exception {
        long user = fx.user("Lin", "lin");
        change(fx.tokenFor(user), "{\"currentPassword\":\"password123\",\"newPassword\":\"short\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("password must be 8-64 characters."));
    }

    @Test
    void changePassword_success_returnsWorkingToken() throws Exception {
        long user = fx.user("Lin", "lin");
        String response = change(fx.tokenFor(user),
                "{\"currentPassword\":\"password123\",\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.id").value(user))
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andReturn().getResponse().getContentAsString();
        String fresh = JsonPath.read(response, "$.data.token");
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + fresh)).andExpect(status().isOk());
    }

    @Test
    void changePassword_oldTokenRejected() throws Exception {
        long user = fx.user("Lin", "lin");
        String old = fx.tokenFor(user);
        change(old, "{\"currentPassword\":\"password123\",\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isOk());
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + old))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
    }

    @Test
    void forcedChange_ignoresCurrentAndClearsFlag() throws Exception {
        long user = fx.user("Lin", "lin");
        jdbc.update("UPDATE `user` SET must_change_password = 1 WHERE id = ?", user);
        String response = change(fx.tokenFor(user),
                "{\"currentPassword\":\"whatever-wrong\",\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(jdbc.queryForObject("SELECT must_change_password FROM `user` WHERE id = ?", Integer.class, user))
                .isZero();
        String fresh = JsonPath.read(response, "$.data.token");
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + fresh))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(false));
    }

    @Test
    void forcedChange_sameAsTemporary_400() throws Exception {
        long user = fx.user("Lin", "lin");
        jdbc.update("UPDATE `user` SET must_change_password = 1 WHERE id = ?", user);
        change(fx.tokenFor(user), "{\"newPassword\":\"password123\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("Choose a password different from the temporary one."));
    }

    @Test
    void changePassword_canSignInWithNewPasswordOnly() throws Exception {
        long user = fx.user("Lin", "lin");
        change(fx.tokenFor(user), "{\"currentPassword\":\"password123\",\"newPassword\":\"brand-new-pass\"}")
                .andExpect(status().isOk());
        login("lin", "brand-new-pass").andExpect(status().isOk());
        login("lin", "password123").andExpect(status().isUnauthorized());
    }
}

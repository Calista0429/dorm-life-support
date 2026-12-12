package com.tongshe.auth;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;

import java.time.Duration;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class AuthControllerTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    private String login(String account, String password) {
        return "{\"account\":\"" + account + "\",\"password\":\"" + password + "\"}";
    }

    @Test
    void login_correctPassword_returnsTokenAndUser() throws Exception {
        long id = fx.user("Lin", "lin");
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("lin", "password123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.user.id").value(id))
                .andExpect(jsonPath("$.data.user.name").value("Lin"))
                .andExpect(jsonPath("$.data.user.account").value("lin"))
                .andExpect(jsonPath("$.data.user.passwordHash").doesNotExist());
    }

    @Test
    void login_wrongPassword_returns401LoginFailed() throws Exception {
        fx.user("Lin", "lin");
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("lin", "nope-nope")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("LOGIN_FAILED"))
                .andExpect(jsonPath("$.msg").value("Account or password is incorrect."));
    }

    @Test
    void login_passwordOver72Bytes_isAnOrdinaryLoginFailure() throws Exception {
        fx.user("Lin", "lin");
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("lin", "密".repeat(30))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("LOGIN_FAILED"));
    }

    @Test
    void login_unknownAccount_returnsSameFailureAsWrongPassword() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("ghost", "password123")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("LOGIN_FAILED"))
                .andExpect(jsonPath("$.msg").value("Account or password is incorrect."));
    }

    @Test
    void login_blankFields_returns400() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(login("", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void me_withoutToken_returns401() throws Exception {
        mvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
    }

    @Test
    void me_withGarbageToken_returns401() throws Exception {
        mvc.perform(get("/api/me").header("Authorization", "Bearer not-a-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void me_withTokenOfDeletedUser_returns401() throws Exception {
        long id = fx.user("Lin", "lin");
        String token = fx.tokenFor(id);
        jdbc.update("DELETE FROM `user` WHERE id = ?", id);
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void me_withToken_listsActiveRoomsOnly() throws Exception {
        long id = fx.user("Lin", "lin");
        long active = fx.room();
        long left = fx.room();
        fx.member(active, id, Role.ADMIN);
        fx.member(left, id, Role.MEMBER, "LEFT");

        mvc.perform(get("/api/me").header("Authorization", "Bearer " + fx.tokenFor(id)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(id))
                .andExpect(jsonPath("$.data.name").value("Lin"))
                .andExpect(jsonPath("$.data.account").value("lin"))
                .andExpect(jsonPath("$.data.rooms", hasSize(1)))
                .andExpect(jsonPath("$.data.rooms[0].roomId").value(active))
                .andExpect(jsonPath("$.data.rooms[0].apartment").value("Maple Court"))
                .andExpect(jsonPath("$.data.rooms[0].building").value("B3"))
                .andExpect(jsonPath("$.data.rooms[0].roomNo").value("402"))
                .andExpect(jsonPath("$.data.rooms[0].role").value("ADMIN"));
    }

    @Test
    void me_withExpiredToken_returns401() throws Exception {
        long id = fx.user("Lin", "lin");
        String token = fx.tokenFor(id);

        clock.setInstant(clock.instant().plus(Duration.ofDays(6)));
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token)).andExpect(status().isOk());

        clock.setInstant(clock.instant().plus(Duration.ofDays(2)));
        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
    }
}

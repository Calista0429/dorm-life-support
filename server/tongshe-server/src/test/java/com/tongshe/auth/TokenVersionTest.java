package com.tongshe.auth;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class TokenVersionTest extends IntegrationTest {

    private static final String SECRET = "tongshe-test-secret-0123456789abcdef0123456789";

    @Autowired
    Fixtures fx;

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    @Test
    void tokenWithoutTv_acceptedWhileVersionZero() throws Exception {
        long user = fx.user("Lin", "lin");
        String legacy = Jwts.builder()
                .claim("uid", user)
                .issuedAt(Date.from(clock.instant()))
                .expiration(Date.from(clock.instant().plusSeconds(3600)))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256)
                .compact();
        mvc.perform(get("/api/me").header("Authorization", bearer(legacy)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(false));
    }

    @Test
    void tokenWithOldTv_rejected() throws Exception {
        long user = fx.user("Lin", "lin");
        String old = fx.tokenFor(user);
        jdbc.update("UPDATE `user` SET token_version = 1 WHERE id = ?", user);
        mvc.perform(get("/api/me").header("Authorization", bearer(old)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
        mvc.perform(get("/api/me").header("Authorization", bearer(fx.tokenFor(user))))
                .andExpect(status().isOk());
    }

    @Test
    void mustChange_gatesEverythingButMeAndPassword() throws Exception {
        long user = fx.user("Lin", "lin");
        long room = fx.room();
        fx.member(room, user, Role.MEMBER);
        jdbc.update("UPDATE `user` SET must_change_password = 1 WHERE id = ?", user);
        String token = fx.tokenFor(user);

        mvc.perform(get("/api/me").header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mustChangePassword").value(true));
        mvc.perform(get("/api/rooms/" + room + "/overview").header("Authorization", bearer(token)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("PASSWORD_CHANGE_REQUIRED"));
        mvc.perform(post("/api/invites/ABC234/join").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("PASSWORD_CHANGE_REQUIRED"));
        mvc.perform(put("/api/me/password").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"brand-new-pass\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void login_returnsMustChangePassword() throws Exception {
        long user = fx.user("Lin", "lin");
        jdbc.update("UPDATE `user` SET must_change_password = 1 WHERE id = ?", user);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"account\":\"lin\",\"password\":\"password123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.mustChangePassword").value(true));
    }
}

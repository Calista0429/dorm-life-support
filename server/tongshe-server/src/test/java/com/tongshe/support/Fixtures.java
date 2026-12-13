package com.tongshe.support;

import com.tongshe.pojo.enums.Role;
import com.tongshe.service.impl.JwtService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
import java.util.LinkedHashMap;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/** Test data builders over plain SQL. Later tasks add more. Every user gets the password {@code password123}. */
@TestComponent
public class Fixtures {

    public static final String PASSWORD = "password123";

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final JwtService jwtService;
    private final String passwordHash = new BCryptPasswordEncoder().encode(PASSWORD);

    private final MockMvc mvc;
    private final ObjectMapper json;

    public Fixtures(JdbcTemplate jdbc, Clock clock, JwtService jwtService, MockMvc mvc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.jwtService = jwtService;
        this.mvc = mvc;
        this.json = json;
    }

    /**
     * Creates an EQUAL-split UTILITIES expense dated today (room time) through the real endpoint, so every rule
     * applies, and returns its id. The creator must be an active member of the room, as must payer and participants.
     */
    public long expense(long roomId, long creatorId, long payerId, String amount, List<Long> participants) {
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("title", "Test expense");
            body.put("amount", amount);
            body.put("category", "UTILITIES");
            body.put("payerId", payerId);
            body.put("occurredOn", LocalDate.now(clock.withZone(ZoneId.of("Asia/Shanghai"))).toString());
            body.put("splitMethod", "EQUAL");
            body.put("participants", participants.stream().map(id -> Map.of("userId", id)).toList());
            String response = mvc.perform(post("/api/rooms/" + roomId + "/expenses")
                            .header("Authorization", "Bearer " + tokenFor(creatorId))
                            .header("Idempotency-Key", UUID.randomUUID().toString())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(body)))
                    .andReturn().getResponse().getContentAsString();
            Number id = JsonPath.read(response, "$.data.id");
            return id.longValue();
        } catch (Exception e) {
            throw new IllegalStateException("Fixtures.expense failed", e);
        }
    }

    public long user(String name, String account) {
        return insert("INSERT INTO `user` (name, account, password_hash, created_at) VALUES (?, ?, ?, ?)",
                name, account, passwordHash, Timestamp.from(clock.instant()));
    }

    public long room() {
        return insert("INSERT INTO room (apartment, building, room_no, timezone, created_at) VALUES (?, ?, ?, ?, ?)",
                "Maple Court", "B3", "402", "Asia/Shanghai", Timestamp.from(clock.instant()));
    }

    public void member(long roomId, long userId, Role role) {
        member(roomId, userId, role, "ACTIVE");
    }

    public void member(long roomId, long userId, Role role, String status) {
        insert("INSERT INTO room_member (room_id, user_id, role, status, joined_at) VALUES (?, ?, ?, ?, ?)",
                roomId, userId, role.name(), status, Timestamp.from(clock.instant()));
    }

    /** A valid invite code for the room, expiring 7 days from now. Returns the code. */
    public String invite(long roomId) {
        String code = "ABC234";
        jdbc.update("INSERT INTO room_invite (room_id, code, expires_at, revoked, created_by, created_at) VALUES (?, ?, ?, 0, 0, ?)",
                roomId, code, Timestamp.from(clock.instant().plus(Duration.ofDays(7))), Timestamp.from(clock.instant()));
        return code;
    }

    public String tokenFor(long userId) {
        Integer tv = jdbc.queryForObject("SELECT token_version FROM `user` WHERE id = ?", Integer.class, userId);
        return jwtService.issue(userId, tv == null ? 0 : tv);
    }

    private long insert(String sql, Object... args) {
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            for (int i = 0; i < args.length; i++) {
                ps.setObject(i + 1, args[i]);
            }
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }
}

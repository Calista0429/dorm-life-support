package com.tongshe.support;

import com.tongshe.pojo.enums.Role;
import com.tongshe.service.impl.JwtService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.boot.test.context.TestComponent;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;

/** Test data builders over plain SQL. Later tasks add more. Every user gets the password {@code password123}. */
@TestComponent
public class Fixtures {

    public static final String PASSWORD = "password123";

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final JwtService jwtService;
    private final String passwordHash = new BCryptPasswordEncoder().encode(PASSWORD);

    public Fixtures(JdbcTemplate jdbc, Clock clock, JwtService jwtService) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.jwtService = jwtService;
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
        return jwtService.issue(userId);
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

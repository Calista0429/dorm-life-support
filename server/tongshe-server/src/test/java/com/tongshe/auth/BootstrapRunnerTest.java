package com.tongshe.auth;

import com.tongshe.TongsheApplication;
import com.tongshe.service.impl.BootstrapRunner;
import com.tongshe.support.IntegrationTest;
import com.tongshe.support.TestContainers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

@TestPropertySource(properties = {
        "tongshe.bootstrap.enabled=true",
        "tongshe.bootstrap.admin-name=Lin",
        "tongshe.bootstrap.admin-account=lin",
        "tongshe.bootstrap.admin-password=s3cret-pass word",
        "tongshe.bootstrap.apartment=Maple Court",
        "tongshe.bootstrap.building=B3",
        "tongshe.bootstrap.room-no=402"
})
class BootstrapRunnerTest extends IntegrationTest {

    @Autowired
    BootstrapRunner runner;
    @Autowired
    ApplicationArguments args;
    @Autowired
    PasswordEncoder encoder;

    @Test
    void emptyDb_createsAdminRoomAndMembership() {
        runner.run(args);

        Map<String, Object> user = jdbc.queryForMap("SELECT * FROM `user`");
        assertThat(user.get("name")).isEqualTo("Lin");
        assertThat(user.get("account")).isEqualTo("lin");
        assertThat(encoder.matches("s3cret-pass word", (String) user.get("password_hash"))).isTrue();

        Map<String, Object> room = jdbc.queryForMap("SELECT * FROM room");
        assertThat(room.get("apartment")).isEqualTo("Maple Court");
        assertThat(room.get("building")).isEqualTo("B3");
        assertThat(room.get("room_no")).isEqualTo("402");
        assertThat(room.get("timezone")).isEqualTo("Asia/Shanghai");

        Map<String, Object> member = jdbc.queryForMap("SELECT * FROM room_member");
        assertThat(member.get("role")).isEqualTo("ADMIN");
        assertThat(member.get("status")).isEqualTo("ACTIVE");
        assertThat(member.get("user_id")).isEqualTo(user.get("id"));
        assertThat(member.get("room_id")).isEqualTo(room.get("id"));
    }

    @Test
    void nonEmptyDb_doesNothing() {
        jdbc.update("INSERT INTO `user` (name, account, password_hash, created_at) VALUES ('X','x','h', NOW(3))");

        runner.run(args);

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM `user`", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room_member", Integer.class)).isZero();
    }

    @Test
    void runningTwice_isIdempotent() {
        runner.run(args);
        runner.run(args);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM `user`", Integer.class)).isEqualTo(1);
    }

    @Test
    void missingAdminAccount_failsWithClearMessage() {
        assertStartupFails("tongshe.bootstrap.admin-account", "", "tongshe.bootstrap.admin-account is required");
    }

    @Test
    void whitespaceOnlyRoomNo_failsWithClearMessage() {
        assertStartupFails("tongshe.bootstrap.room-no", "   ", "tongshe.bootstrap.room-no is required");
    }

    @Test
    void invalidName_failsNamingTheVariable() {
        assertStartupFails("tongshe.bootstrap.admin-name", "N".repeat(21),
                "tongshe.bootstrap.admin-name (TONGSHE_BOOTSTRAP_ADMIN_NAME) must be 1-20 characters");
    }

    @Test
    void invalidAccount_failsNamingTheVariable() {
        assertStartupFails("tongshe.bootstrap.admin-account", "li n!",
                "tongshe.bootstrap.admin-account (TONGSHE_BOOTSTRAP_ADMIN_ACCOUNT) must be 3-32 letters or digits");
    }

    @Test
    void shortPassword_failsWithoutEchoingIt() {
        assertStartupFails("tongshe.bootstrap.admin-password", "short7!",
                "tongshe.bootstrap.admin-password (TONGSHE_BOOTSTRAP_ADMIN_PASSWORD) must be 8-64 characters");
    }

    @Test
    void passwordOver72Bytes_fails() {
        assertStartupFails("tongshe.bootstrap.admin-password", "密".repeat(25),
                "tongshe.bootstrap.admin-password (TONGSHE_BOOTSTRAP_ADMIN_PASSWORD) is too long (at most 72 bytes in UTF-8)");
    }

    @Test
    void overlongApartmentBuildingAndRoomNo_fail() {
        assertStartupFails("tongshe.bootstrap.apartment", "A".repeat(41),
                "tongshe.bootstrap.apartment (TONGSHE_BOOTSTRAP_APARTMENT) must be at most 40 characters");
        assertStartupFails("tongshe.bootstrap.building", "B".repeat(21),
                "tongshe.bootstrap.building (TONGSHE_BOOTSTRAP_BUILDING) must be at most 20 characters");
        assertStartupFails("tongshe.bootstrap.room-no", "R".repeat(21),
                "tongshe.bootstrap.room-no (TONGSHE_BOOTSTRAP_ROOM_NO) must be at most 20 characters");
    }

    /** Boots a second, minimal application context against the same database with one property overridden. */
    private void assertStartupFails(String overrideKey, String overrideValue, String expectedMessage) {
        SpringApplication app = new SpringApplicationBuilder(TongsheApplication.class)
                .web(WebApplicationType.NONE)
                .profiles("test")
                .build();
        // command-line arguments outrank application.yml, which holds placeholders for the datasource
        Map<String, String> props = new LinkedHashMap<>();
        props.put("spring.datasource.url", TestContainers.MYSQL.getJdbcUrl());
        props.put("spring.datasource.username", TestContainers.MYSQL.getUsername());
        props.put("spring.datasource.password", TestContainers.MYSQL.getPassword());
        props.put("tongshe.bootstrap.enabled", "true");
        props.put("tongshe.bootstrap.admin-name", "Lin");
        props.put("tongshe.bootstrap.admin-account", "lin");
        props.put("tongshe.bootstrap.admin-password", "password123");
        props.put("tongshe.bootstrap.apartment", "Maple Court");
        props.put("tongshe.bootstrap.building", "B3");
        props.put("tongshe.bootstrap.room-no", "402");
        props.put(overrideKey, overrideValue); // a repeated key would be joined into one comma-separated value
        String[] args = props.entrySet().stream().map(e -> "--" + e.getKey() + "=" + e.getValue()).toArray(String[]::new);
        Throwable failure = catchThrowable(() -> {
            try (ConfigurableApplicationContext ignored = app.run(args)) {
                // not reached
            }
        });
        assertThat(failure).isNotNull();
        Throwable root = failure;
        while (root.getCause() != null) {
            root = root.getCause();
        }
        assertThat(root).isInstanceOf(IllegalStateException.class).hasMessage(expectedMessage);
    }
}

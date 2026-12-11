package com.tongshe;

import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ApplicationContextTest extends IntegrationTest {

    @Test
    void contextLoads_andFlywayCreatedTables() {
        List<String> tables = jdbc.queryForList("SHOW TABLES", String.class);

        assertThat(tables).contains(
                "user", "room", "room_member", "room_invite", "expense",
                "expense_share", "payment", "expense_event", "attachment", "idempotency_record");
    }
}

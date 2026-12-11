package com.tongshe.support;

import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Statement;
import java.util.List;

/**
 * Empties every application table between tests. {@code flyway_schema_history} is kept so migrations are not re-run.
 */
public final class DbCleaner {

    private static final String TABLES_SQL = """
            SELECT table_name FROM information_schema.tables
            WHERE table_schema = DATABASE()
              AND table_type = 'BASE TABLE'
              AND table_name <> 'flyway_schema_history'
            """;

    private DbCleaner() {
    }

    public static void truncateAll(JdbcTemplate jdbc) {
        List<String> tables = jdbc.queryForList(TABLES_SQL, String.class);
        // FOREIGN_KEY_CHECKS is per session, so every statement must run on the same connection.
        jdbc.execute((ConnectionCallback<Void>) connection -> {
            try (Statement statement = connection.createStatement()) {
                statement.execute("SET FOREIGN_KEY_CHECKS = 0");
                for (String table : tables) {
                    statement.execute("TRUNCATE TABLE `" + table + "`");
                }
                statement.execute("SET FOREIGN_KEY_CHECKS = 1");
            }
            return null;
        });
    }
}

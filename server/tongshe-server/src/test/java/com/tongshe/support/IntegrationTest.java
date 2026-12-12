package com.tongshe.support;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;

/**
 * Base class for tests that need the full application against real MySQL. Before each test every table is emptied
 * and the clock is reset to {@link #DEFAULT_NOW}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({IntegrationTest.MutableClockConfig.class, InMemoryObjectStorage.Config.class})
public abstract class IntegrationTest implements TestContainers {

    public static final Instant DEFAULT_NOW = Instant.parse("2026-12-10T01:00:00Z");

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected MutableClock clock;

    @Autowired
    protected JdbcTemplate jdbc;

    @BeforeEach
    void resetDatabaseAndClock() {
        DbCleaner.truncateAll(jdbc);
        clock.setInstant(DEFAULT_NOW);
    }

    @TestConfiguration(proxyBeanMethods = false)
    public static class MutableClockConfig {

        @Bean
        @Primary
        MutableClock mutableClock() {
            return new MutableClock(DEFAULT_NOW);
        }
    }
}

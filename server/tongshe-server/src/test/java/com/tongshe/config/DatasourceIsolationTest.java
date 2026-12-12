package com.tongshe.config;

import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DatasourceIsolationTest extends IntegrationTest {

    @Test
    void datasource_usesReadCommitted() {
        assertThat(jdbc.queryForObject("SELECT @@transaction_isolation", String.class)).isEqualTo("READ-COMMITTED");
    }
}

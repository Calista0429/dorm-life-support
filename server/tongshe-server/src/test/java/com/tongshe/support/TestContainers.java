package com.tongshe.support;

import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.lifecycle.Startable;
import org.testcontainers.mysql.MySQLContainer;

/**
 * JVM-wide singleton containers, started once on first use and never stopped by a Spring context (Testcontainers'
 * Ryuk removes them when the JVM exits). Implement this interface on a test class to get them: Spring Boot finds
 * {@code @ServiceConnection} fields on implemented interfaces. Containers are not registered as beans, so closing
 * one cached context cannot stop a container that other cached contexts still use.
 */
public interface TestContainers {

    @ServiceConnection
    MySQLContainer MYSQL = started(new MySQLContainer("mysql:8.4")
            .withDatabaseName("tongshe")
            .withUrlParam("serverTimezone", "UTC"));

    private static <C extends Startable> C started(C container) {
        container.start();
        return container;
    }
}

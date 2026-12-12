# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this directory.

## Project

同舍 (Tongshe): the backend of a dorm shared-expense app. Roommates record shared bills, confirm their shares, and record and verify repayments. It is Spring Boot 4.2 on Java 21, a Maven multi-module project under groupId `com.tongshe`, root package `com.tongshe`. Every HTTP API path starts with `/api`. The React client lives in `../web`.

## Build & Run

**Build with any JDK 21 (e.g. Temurin).** The machine's default `java` is 26. Point Maven at a JDK 21 before any build or test:

```bash
export JAVA_HOME=$HOME/.jdks/jdk-21.0.13+9/Contents/Home   # example: any JDK 21 home works
mvn -q verify                                      # build + all tests (run from server/)
```

There is no Maven wrapper (`mvnw`); use a system `mvn`.

Run locally against the services in `../docker-compose.yml`:

```bash
docker compose -f ../docker-compose.yml up -d
mvn -q install -DskipTests
mvn -pl tongshe-server spring-boot:run -Dspring-boot.run.profiles=dev
```

### Tests

JUnit 5. **Docker must be running.** Integration tests start a real MySQL 8.4 through Testcontainers.

```bash
mvn -q verify                                                          # everything
mvn -q -pl tongshe-server -am test -Dtest=ApplicationContextTest       # one class
mvn -q -pl tongshe-server -am test -Dtest='ApplicationContextTest#contextLoads_andFlywayCreatedTables'
```

Surefire runs tests with `-Duser.timezone=UTC`, the same as production (`TongsheApplication.main`).

Test support lives in `tongshe-server/src/test/java/com/tongshe/support/`:

- **`IntegrationTest`**: base class for full-application tests (`@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")`). It exposes `mvc` (MockMvc), `clock` (`MutableClock`) and `jdbc` (`JdbcTemplate`). Before each test, `DbCleaner` truncates every table except `flyway_schema_history`, and the clock is reset to `2026-12-10T01:00:00Z`.
- **`TestContainers`**: JVM-wide singleton containers with `@ServiceConnection`. They are started once and never stopped by a Spring context. A test class gets them by implementing the interface, which `IntegrationTest` already does.
- **`MutableClock`**: registered `@Primary` over the app's `Clock`. Move time with `clock.setInstant(...)`.

The `test` profile (`src/test/resources/application-test.yml`) fixes the JWT secret and disables first-run bootstrap.

### Local config

Secrets are **not** committed. All settings come from `TONGSHE_*` environment variables (see `application.yml`). Alternatively, copy `tongshe-server/src/main/resources/application-dev.yml.example` to `application-dev.yml` (git-ignored) and run with the `dev` profile. `tongshe.jwt.secret` has no default and must be at least 32 bytes.

## Module layout

- **tongshe-common**: infrastructure with no business logic. `com.tongshe.common.*`: `Result`/`PageResult` envelopes, exceptions, `BaseContext` (current user id, a ThreadLocal), constants. The `@ConfigurationProperties` classes (`TongsheProperties`) live in `tongshe-server`, under `config/`.
- **tongshe-pojo**: plain data objects only (`entity`, `dto`, `vo`, `enums`). No Spring, no logic.
- **tongshe-server**: the application. Entry point `com.tongshe.TongsheApplication`, plus config, web layer, controllers, services, MyBatis mappers, and Flyway migrations in `src/main/resources/db/migration`.

## Architecture & conventions

- **Request flow:** `controller` → `service` (interface) → `service/impl` → `mapper` (MyBatis interface) → `resources/mapper/*.xml`. Controllers return `Result<T>`, never raw entities.
- **Schema:** managed by Flyway only. Never edit an applied migration; add `V{n}__description.sql`. Tables are InnoDB `utf8mb4`.
- **Time:** inject `java.time.Clock` (bean in `config/ClockConfig`) and never call `Instant.now()` directly, so tests can move time. Timestamps are `Instant`, stored as UTC `DATETIME(3)`; the JVM default timezone is UTC. Calendar dates are `LocalDate`.
- **Money:** `BigDecimal` in Java, `DECIMAL(10,2)` in MySQL. Never use floating point.
- **Timestamps:** set explicitly from the injected `Clock` in services (for example `createdAt(clock.instant())`). The `@AutoFill` annotation and `AutoFillAspect` exist (a mapper method annotated `@AutoFill(OperationType.INSERT|UPDATE)` would get `createdAt`/`updatedAt` set from the `Clock`), but no mapper uses them today. Don't assume timestamps are filled for you.
- **Exceptions:** `web/GlobalExceptionHandler` turns exceptions into `Result` error bodies. Don't catch-and-wrap in controllers.
- **Redis:** the dependency and `RedisConfiguration` remain, but phase 1 business logic must not depend on Redis.
- **API docs:** springdoc-openapi, at `/swagger-ui.html` and `/v3/api-docs`.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

苍穹外卖 (Sky Take-Out) — a Spring Boot 2.7.3 food-delivery backend with two API surfaces: an **admin** management console and a WeChat mini-program **user** client. Maven multi-module project under group `com.sky`.

## Build & Run

**Critical: build with JDK 1.8.** The default JDK on this machine (Java 26) breaks the project's Lombok 1.18.20. Point Maven at the JDK 8 install before any build or test:

```bash
export JAVA_HOME=/Library/Java/JavaVirtualMachines/jdk1.8.0_311.jdk/Contents/Home
mvn clean install          # build all modules (run from repo root)
mvn -pl sky-server spring-boot:run   # run the server (port 8080)
```

There is no Maven wrapper (`mvnw`) — use a system `mvn`.

### Tests

JUnit 5 (Jupiter). Tests live only in `sky-server/src/test`.

```bash
mvn -pl sky-server test                              # all server tests
mvn -pl sky-server test -Dtest=ReportServiceImplTest # one test class
mvn -pl sky-server test -Dtest=ReportMapperIT#getSalesTop10_atMostTenAndDescending  # one method
```

Naming convention: `*IT` = integration tests that hit MySQL/Redis via `@SpringBootTest` (require a running DB — they use `@Transactional` to roll back); plain `*Test` may be pure unit tests. `surefire` is configured with `failIfNoTests=false`.

### Local config

Runtime secrets are **not** committed. Copy `sky-server/src/main/resources/application-dev.yml.example` to `application-dev.yml` (git-ignored) and fill in MySQL, Redis, AWS S3, and WeChat credentials. `application.yml` references these via `${sky.*}` placeholders and activates the `dev` profile.

## Module layout

- **sky-common** — cross-cutting infrastructure with no business logic: `Result`/`PageResult` response wrappers, `BaseException` hierarchy, constants, `@ConfigurationProperties` classes (`JwtProperties`, `AWSOssProperties`, etc.), util classes (`JwtUtil`, `AWSOssutil`, `WeChatPayUtil`, `HttpClientUtil`), `BaseContext`, and `JacksonObjectMapper`.
- **sky-pojo** — plain data objects only: `entity` (DB tables), `dto` (request payloads), `vo` (response views). No Spring, no logic.
- **sky-server** — the application: controllers, services, MyBatis mappers, config, aspects, interceptors. Entry point `com.sky.SkyApplication`.

## Architecture & conventions

**Request flow:** `controller/{admin,user}` → `service` (interface) → `service/impl` → `mapper` (MyBatis interface) → `mapper/*.xml`. Controllers return `Result<T>` / `Result<PageResult>`; never raw entities.

**Two authentication realms.** `WebMvcConfiguration` registers two JWT interceptors:
- `JwtTokenAdminInterceptor` guards `/admin/**` (except `/admin/employee/login`), reads the `token` header.
- `JwtTokenUserInterceptor` guards `/user/**` (except `/user/user/login`, `/user/shop/status`), reads the `authentication` header.

Each interceptor parses the JWT and stashes the caller's id (employee id or user id) into `BaseContext` — a `ThreadLocal<Long>`. Service and aspect code reads the current user via `BaseContext.getCurrentId()`. The two realms have **separate JWT secrets and token-header names** configured under `sky.jwt` in `application.yml`.

**Public-field auto-fill (AOP).** Mapper methods annotated `@AutoFill(OperationType.INSERT|UPDATE)` get `createTime`/`updateTime`/`createUser`/`updateUser` populated automatically by `AutoFillAspect` via reflection (setter names come from `AutoFillConstant`, the user id from `BaseContext`). When adding insert/update mapper methods on auditable entities, annotate them with `@AutoFill` instead of setting these fields by hand.

**Exceptions → HTTP.** Throw a subclass of `BaseException` (e.g. `AccountNotFoundException`, `DeletionNotAllowedException`); `GlobalExceptionHandler` converts it to a `Result` error response. Don't catch-and-wrap in controllers.

**JSON serialization.** `JacksonObjectMapper` is registered first in the converter chain to format Java 8 `LocalDate`/`LocalDateTime`/`LocalTime` with project-specific patterns. Use `java.time` types on POJOs, not `java.util.Date`.

**MyBatis.** Mapper XML lives in `sky-server/src/main/resources/mapper/`. Camel-case ↔ snake_case mapping is on; `type-aliases-package` is `com.sky.entity`. PageHelper drives paginated queries (DTOs ending in `PageQueryDTO`).

**Object storage.** File upload uses AWS S3 via `AWSOssutil`, wired by `AWSPropertiesConfiguration` (`@ConditionalOnMissingBean`). An `AliOssUtil` also exists for Alibaba Cloud OSS but is not the active upload path.

**API docs.** Knife4j/Swagger at `/doc.html`, split into "管理端" (`com.sky.controller.admin`) and "用户端" (`com.sky.controller.user`) groups.

**Caching & transactions.** `@EnableCaching` and `@EnableTransactionManagement` are on. Redis backs caching and short-lived state. Circular references are allowed (`spring.main.allow-circular-references: true`). Setmeal reads use Spring Cache annotations directly on controller methods: user-side `SetmealController.list` is `@Cacheable(cacheNames="setmealCache", key="#categoryId")`; every admin write (`@CachePut` on save, `@CacheEvict(allEntries=true)` on update/delete/status-change) keeps that cache consistent. Follow this pattern when adding cached read paths rather than calling Redis by hand.

**Reports & Excel export.** `ReportServiceImpl` builds statistics (turnover/user/order/top10) and exports the business-data report by constructing an Apache POI `XSSFWorkbook` **in code** — there is no `.xlsx` template resource. `exportBusinessData(HttpServletResponse)` streams the file back via `response.getOutputStream()` with `Content-Disposition: attachment; filename=businessReport.xlsx`; the controller returns `void`, not a `Result`.

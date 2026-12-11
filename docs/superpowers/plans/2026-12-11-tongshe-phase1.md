# Tongshe Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the sky-take-out repo into Tongshe phase 1. It covers a Spring Boot 4 backend and a React web app for login/join, room overview, and the shared-expense ledger: create, split, confirm, record an offline payment, verify it, edit and void.

**Architecture:**
- **Backend.** A Maven multi-module backend under `server/` (`tongshe-common`, `tongshe-pojo`, `tongshe-server`). It keeps the existing controller → service → impl → MyBatis mapper layering. The schema lives in Flyway and integration tests run on Testcontainers MySQL + MinIO.
- **Frontend.** A Vite + React + TypeScript SPA under `web/`. It talks to `/api/**` through one fetch client and is styled with Tailwind v4 theme tokens taken from the Figma English page.
- **Shared contract.** Both halves code against the single API contract defined in this plan, and both test the split algorithm against `shared/split-cases.json`.

**Tech Stack:**
- Backend: Java 21, Spring Boot 4.2.0, MyBatis starter 4.1.0, PageHelper starter 4.1.1, Flyway (Boot-managed) + `flyway-mysql`, springdoc-openapi 3.2.1, jjwt 0.13.0, AWS SDK v2 BOM 2.60.4, spring-security-crypto (Boot-managed), Testcontainers 2.x (Boot-managed), MySQL 8.4.
- Frontend: Vite 8, React 19, TypeScript, React Router 7, TanStack Query 5, react-hook-form + zod, Tailwind CSS 4, Radix UI primitives, lucide-react, Vitest + React Testing Library + MSW 2, Playwright (screenshots only).

**Spec:** `docs/superpowers/specs/2026-12-11-tongshe-phase1-design.md`

## Global Constraints

- **UI language.** English only. Copy comes verbatim from the Figma English page (file `EHdHz2iu5xS9CcqL4pG1UL`, page `16:176`, desktop section `16:319`). Copy that is missing from Figma is written in the same tone. Add no i18n framework.
- **Backend runtime.** Java 21. Root package `com.tongshe`, groupId `com.tongshe`.
- **API path.** Every API path starts with `/api`.
- **Money.** Use `BigDecimal` in Java and `DECIMAL(10,2)` in MySQL.
  - Amounts travel over JSON as **strings with exactly 2 decimals** (`"248.60"`), in both directions.
  - An input amount must match `^(0|[1-9]\d{0,5})(\.\d{1,2})?$` and be `> 0`, so the maximum is `999999.99`.
  - Never use floating point for money in either language.
- **Time.** Timestamps are `Instant`, stored as UTC (`DATETIME(3)`), with the JVM default timezone set to UTC. Calendar dates (`occurred_on`) are `LocalDate`.
  - "Today" and "this month" are computed in the room's timezone (default `Asia/Shanghai`) from an injectable `java.time.Clock` bean.
- **Display formats.**
  - Money: `¥ 1,248.60`.
  - Dates: `Dec 10` and `Thursday, Dec 10`.
  - Categories: `UTILITIES`/`INTERNET`/`SUPPLIES`/`REPAIRS`/`OTHER`, shown as Utilities / Internet / Supplies / Repairs / Other.
  - Payment methods: `WECHAT`/`ALIPAY`/`CASH`/`OTHER`, shown as WeChat transfer (external) / Alipay (external) / Cash / Other.
- **Attachments.**
  - Accepted types: JPG, PNG, PDF.
  - Size: ≤ 10 MB (10 485 760 bytes).
  - Storage: a private S3 bucket. Access only through 10-minute presigned URLs. Local dev and tests use MinIO.
- **Auth.** `Authorization: Bearer <jwt>` with a 7-day TTL. Passwords are hashed with BCrypt.
- **Idempotency.** The `Idempotency-Key` header (a UUID) is required on: create expense, record payment, verify payment.
- **No Redis use.** Phase 1 business logic must not depend on Redis.
- **Nav items.** Shared purchases, Repairs, Monthly reports, Notifications and the bell are rendered **disabled**, with a tooltip `Coming in phase 2` or `Coming in phase 3`.
- **Visual fidelity.** Desktop 1440 wide. Sidebar 224 px, header 76 px, content margin 32 px, panel gap 24 px.
  - Radius: input 8, panel 14, badge 6.
  - Colors come from `docs/design/dorm-life/tokens.json`.
- **Build commands.**
  - Backend: `cd server && JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home mvn -q verify`.
  - Frontend: `cd web && npm test -- --run && npm run build`.

## API Contract (single source of truth for backend and frontend tasks)

**Response envelope.** `Result<T> { code: 1|0, msg: string|null, errorCode: string|null, data: T|null }`.

**Error mapping.** Errors set both the HTTP status and `errorCode`, from enum `com.tongshe.common.exception.ErrorCode`:

| errorCode | HTTP |
|---|---|
| `VALIDATION` | 400 |
| `INVALID_AMOUNT` | 400 |
| `SHARE_SUM_MISMATCH` | 400 |
| `SHARE_TOO_SMALL` | 400 |
| `FILE_TOO_LARGE` | 400 |
| `FILE_TYPE_NOT_ALLOWED` | 400 |
| `INVITE_INVALID` | 400 |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 |
| `LOGIN_FAILED` | 401 |
| `UNAUTHORIZED` | 401 |
| `FORBIDDEN_ROOM` | 403 |
| `FORBIDDEN_ACTION` | 403 |
| `NOT_FOUND` | 404 |
| `ACCOUNT_TAKEN` | 409 |
| `ALREADY_MEMBER` | 409 |
| `VERSION_CONFLICT` | 409 |
| `EXPENSE_LOCKED` | 409 |
| `INVALID_STATE` | 409 |
| `IDEMPOTENCY_KEY_REUSED` | 422 |
| `INTERNAL` | 500 |

`PageResult<T> { total: number, records: T[] }`

**Enums (strings).**

| Name | Values |
|---|---|
| Role | `ADMIN` `MEMBER` |
| MemberStatus | `ACTIVE` `LEFT` |
| ExpenseStatus | `ACTIVE` `VOID` |
| SplitMethod | `EQUAL` `CUSTOM` |
| Category | `UTILITIES` `INTERNET` `SUPPLIES` `REPAIRS` `OTHER` |
| ConfirmStatus | `PENDING` `CONFIRMED` `DISPUTED` |
| SharePaymentStatus | `UNPAID` `PENDING_VERIFY` `SETTLED` `ADVANCED` |
| PaymentStatus | `PENDING_VERIFY` `VERIFIED` `REJECTED` `CANCELLED` |
| PaymentMethod | `WECHAT` `ALIPAY` `CASH` `OTHER` |
| EventType | `CREATED` `UPDATED` `CONFIRMED` `DISPUTED` `PAYMENT_SUBMITTED` `PAYMENT_VERIFIED` `PAYMENT_REJECTED` `VOIDED` |

**Endpoints.** † means the endpoint requires an `Idempotency-Key`. Every `/api/rooms/{roomId}/**` endpoint requires an ACTIVE membership; otherwise it returns 403 `FORBIDDEN_ROOM`.

| Method & path | Body | Returns |
|---|---|---|
| `POST /api/auth/login` | `{account, password}` | `AuthResult {token, user: UserVO}` |
| `GET /api/me` | – | `MeVO {id, name, account, rooms: RoomBriefVO[]}`; `RoomBriefVO {roomId, apartment, building, roomNo, role}` |
| `GET /api/invites/{code}` (public) | – | `InvitePreviewVO {roomId, apartment, building, roomNo, adminName, memberCount}` |
| `POST /api/invites/{code}/join` (token optional) | `{name, account, password}` required when there is no token, ignored otherwise | `AuthResult & {roomId}` |
| `POST /api/rooms/{roomId}/invites` (ADMIN) | – | `InviteVO {code, expiresAt}` (revokes the previous code) |
| `GET /api/rooms/{roomId}/invites/current` (ADMIN) | – | `InviteVO \| null` |
| `GET /api/rooms/{roomId}` | – | `RoomVO {id, apartment, building, roomNo, timezone, myRole, members: MemberVO[]}`; `MemberVO {userId, name, role, joinedAt}`, active members only, ordered by joinedAt |
| `POST /api/rooms/{roomId}/attachments` | multipart `file` | `AttachmentVO {id, fileName, contentType, size}` |
| `GET /api/rooms/{roomId}/attachments/{id}` | – | `AttachmentVO & {url, expiresAt}` |
| `GET /api/rooms/{roomId}/expenses` | query `tab=all\|toConfirm\|unsettled`, `month=YYYY-MM` (only applies to `tab=all`), `q`, `includeVoid=false`, `page=1`, `pageSize=10` | `PageResult<ExpenseListItemVO>` ordered by occurredOn desc, id desc |
| `GET /api/rooms/{roomId}/expenses/summary` | query `month=YYYY-MM` (default: current month in room tz) | `SummaryVO` |
| `GET /api/rooms/{roomId}/overview` | – | `OverviewVO` |
| `POST /api/rooms/{roomId}/expenses` † | `ExpenseUpsertDTO` | `ExpenseDetailVO` |
| `GET /api/rooms/{roomId}/expenses/{id}` | – | `ExpenseDetailVO` |
| `PUT /api/rooms/{roomId}/expenses/{id}` | `ExpenseUpsertDTO & {version}` | `ExpenseDetailVO` |
| `POST /api/rooms/{roomId}/expenses/{id}/void` | `{reason}` | `ExpenseDetailVO` |
| `POST /api/rooms/{roomId}/expenses/{id}/confirm` | `{version}` | `ExpenseDetailVO` |
| `POST /api/rooms/{roomId}/expenses/{id}/dispute` | `{version, reason}` | `ExpenseDetailVO` |
| `POST /api/rooms/{roomId}/expenses/{id}/payments` † | `{version, paidAt, method, attachmentId?, acknowledged: true}` | `PaymentVO {id, amount, payeeName, paidAt, method, status}` |
| `POST /api/rooms/{roomId}/payments/{paymentId}/verify` † | – | `ExpenseDetailVO` |
| `POST /api/rooms/{roomId}/payments/{paymentId}/reject` | `{reason}` | `ExpenseDetailVO` |

**Payload types.**

- `ExpenseUpsertDTO { title, amount, category, payerId, occurredOn, note?, attachmentId?, splitMethod, participants: [{userId, amount?}] }`. `amount` per participant is required iff `splitMethod = CUSTOM`.
- `ExpenseListItemVO { id, code, title, category, totalAmount, payerId, payerName, occurredOn, status, myShare|null, myConfirmStatus|null, myPaymentStatus|null, confirmedCount, participantCount, allConfirmed, paymentState: "SETTLED"|"PARTIAL"|"UNPAID" }`
- `ExpenseDetailVO`:
  - Fields: `{ id, code, title, category, totalAmount, payer: {id,name}, occurredOn, note, attachment: AttachmentVO|null, splitMethod, version, status, voidReason, createdBy: {id,name}, createdAt, confirmedCount, participantCount, allConfirmed, paymentState, shares, events, permissions }`.
  - `shares: [{shareId, userId, name, amount, confirmStatus, paymentStatus, isPayer, activePayment: PaymentVO|null}]`.
  - `events: [{id, type, actorName, payload: object, createdAt}]`, newest first.
  - `permissions: {canConfirm, canDispute, canPay, canEdit, canEditAmounts, canVoid, verifiablePaymentIds: number[]}`.
- `SummaryVO`:
  - Month scope: `{ month, totalAmount, expenseCount, activeMemberCount, perPerson, myShare, mySettled, myToPay, myPendingVerify }`.
  - All-time outstanding: `{ outstandingToConfirmCount, outstandingToPay, outstandingPendingVerify }`.
- `OverviewVO { summary: SummaryVO, toConfirm: [{expenseId, title, myShare}], toVerify: [{paymentId, expenseId, title, fromName, amount}], recentExpenses: ExpenseListItemVO[] (max 5), activity: [{type, actorName, expenseId, expenseTitle, payload, createdAt}] (max 10) }`

## Domain Rules (pinned values; tasks reference these by name)

- **R1 Equal split.**
  - Convert to cents. `base = cents / n`. `remainder = cents % n`.
  - Sort participant userIds ascending; the first `remainder` of them get `base + 1`.
  - Every share must be ≥ 0.01, else `SHARE_TOO_SMALL`.
- **R2 Custom split.**
  - The sum must equal the total, else `SHARE_SUM_MISMATCH`.
  - The message reads `Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).` and uses "over" when the sum exceeds the total.
  - Every share must be ≥ 0.01.
- **R3 Snapshot.** Shares are rows in `expense_share` tagged `expense_version`. The current shares are those with `expense_version = expense.version`.
- **R4 Initial share states on create/re-split.**
  - Confirm status: `CONFIRMED` for the creator, `PENDING` for everyone else.
  - Payment status: `ADVANCED` for the payer, `UNPAID` for everyone else.
- **R5 Re-confirm fields.** `amount`, `participants`, `splitMethod`, `payerId`.
  - A change to any of them bumps the version and re-splits (R3, R4).
  - Other fields (`title`, `note`, `category`, `attachmentId`, `occurredOn`) update in place. They still bump `version` for optimistic locking, but **carry the share rows forward unchanged**: copy rows to the new version and keep their statuses.
  - The code is never regenerated.
- **R6 Locked.** A payment is "live" when its status is `PENDING_VERIFY` or `VERIFIED`.
  - When any live payment exists on the current shares, R5 re-confirm fields cannot change → `EXPENSE_LOCKED`.
  - `REJECTED` and `CANCELLED` payments do not lock.
- **R7 Optimistic lock.** These requests carry `version`: PUT, confirm, dispute, record payment. A mismatch → `VERSION_CONFLICT`.
- **R8 Void.**
  - Only the creator can void, at any time; `reason` is required (1–200 chars).
  - Status becomes `VOID`. `PENDING_VERIFY` payments become `CANCELLED` and their shares go back to `UNPAID`. `VERIFIED` payments stay.
  - No further actions are allowed on a void expense → `INVALID_STATE`.
- **R9 Confirm/dispute.**
  - Only for the caller's own current share, on an `ACTIVE` expense.
  - Confirm: `PENDING`/`DISPUTED` → `CONFIRMED`.
  - Dispute: `PENDING` → `DISPUTED`, reason 1–200 chars, stored in the event payload.
  - Confirming an already-confirmed share is a no-op that returns the detail.
- **R10 Record payment.**
  - Preconditions: the caller owns the share; the share is `CONFIRMED` and `UNPAID`; the caller is not the payer; the expense is `ACTIVE`; `acknowledged = true`.
  - Effect: the payment amount = share amount (server-side), payee = expense payer, payment `PENDING_VERIFY`, share `PENDING_VERIFY`.
  - The state change is a conditional update `... WHERE payment_status='UNPAID'`. Zero rows updated → `INVALID_STATE`.
- **R11 Verify/reject.**
  - Only the payee, and only on a `PENDING_VERIFY` payment.
  - Verify → payment `VERIFIED`, share `SETTLED`.
  - Reject → payment `REJECTED` with reason (1–200 chars), share `UNPAID`.
- **R12 Code.**
  - Format `E-{yyyyMM of occurredOn}-{NNN}`: NNN is the zero-padded per-room sequence within that prefix (`max + 1`).
  - Unique index `(room_id, code)`. On a duplicate-key race, retry once.
- **R13 Summary math.** Count only ACTIVE expenses and current shares.
  - `myShare = Σ my shares` for expenses whose `occurredOn` is in the month.
  - `mySettled = Σ` shares in `SETTLED`/`ADVANCED`; `myToPay = Σ UNPAID`; `myPendingVerify = Σ PENDING_VERIFY`. Invariant: `myShare = mySettled + myToPay + myPendingVerify`.
  - `perPerson = totalAmount / activeMemberCount`, rounded HALF_UP to 2 dp; `0.00` when the month is empty.
  - The `outstanding*` fields use the same definitions without the month filter. `outstandingToConfirmCount` counts my shares in `PENDING` or `DISPUTED`.
- **R14 Tabs.**
  - `toConfirm` = expenses where my current share is `PENDING` or `DISPUTED`.
  - `unsettled` = expenses with any current share not in `SETTLED`/`ADVANCED`.
  - `paymentState`: `SETTLED` when every share is `SETTLED`/`ADVANCED`; `PARTIAL` when some non-payer share is `SETTLED`; `UNPAID` otherwise.
- **R15 Invites.**
  - Code: 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. Valid for 7 days.
  - Generating a new code revokes the room's previous codes.
  - A join with a token adds the existing user. A join without a token registers the user, with name 1–20 characters, account 3–32 characters of `[A-Za-z0-9]`, and password 8–64 characters.
  - The account is globally unique → `ACCOUNT_TAKEN`. A user who is already an active member → `ALREADY_MEMBER`.
- **R16 Bootstrap.** Runs once on startup when the `user` table is empty and `tongshe.bootstrap.enabled=true`.
  - Required properties: `tongshe.bootstrap.admin-name`, `admin-account`, `admin-password`, `apartment`, `building`, `room-no`, `timezone` (default `Asia/Shanghai`).
  - A missing required property → fail startup with `IllegalStateException("tongshe.bootstrap.<prop> is required")`.
- **R17 Permissions flags.** Computed with the same predicates the services enforce, from one class: `ExpensePermissions.of(expense, shares, payments, currentUserId)`.

## Review Focus

1. **Stale page confirm.** A roommate edits the amount while I'm looking at the old detail page, and I then click "Confirm my share". I expect a 409 `VERSION_CONFLICT` and the "Expense updated" state card, not confirmation of an amount I never saw. Test: Task 9 `confirm_withStaleVersion_returns409`.
2. **Two tabs, same payment.** I submit "Record payment" in two tabs with two different Idempotency-Keys. I expect exactly one payment; the second request gets `INVALID_STATE`. Test: Task 11 `recordPayment_secondKeySameShare_rejected`.
3. **Month boundary.** At 00:30 on Dec 1 Shanghai time (2026-11-30T16:30Z), the overview must show December, and "today" for date validation must be Dec 1. Test: Task 12 `summary_defaultMonth_usesRoomTimezone`, plus Task 8 `create_occurredOnTomorrowInRoomTz_rejected`.
4. **Amount typing.** Inputs `"1e3"`, `"12."`, `".5"`, `"0.00"`, `"1,000"`, `" 12.50 "`, `"1000000"` must be rejected, except `" 12.50 "`, which is accepted after trim on the frontend only. The backend rejects any whitespace. Tests: Task 5 `MoneyTest`, Task 14 `money.test.ts`.
5. **Left member with a valid token.** A member whose status is `LEFT` still holds a 7-day token. Every room endpoint must return 403 `FORBIDDEN_ROOM`, the payer and participant pickers must exclude them, and old expenses must still show their name. Tests: Task 4 `roomGuard_leftMember_forbidden`, Task 8 `create_participantNotActiveMember_rejected`.

---

## File Structure

```
server/
  pom.xml                                   parent; modules below; Boot 4.2.0 parent
  tongshe-common/src/main/java/com/tongshe/common/
    result/Result.java, result/PageResult.java
    exception/ErrorCode.java, exception/AppException.java
    money/Money.java                        parse/format/validate amounts (R1,R2 helpers)
    split/ShareCalculator.java              R1, R2
  tongshe-pojo/src/main/java/com/tongshe/pojo/
    entity/{User,Room,RoomMember,RoomInvite,Expense,ExpenseShare,Payment,ExpenseEvent,Attachment,IdempotencyRecord}.java
    enums/{Role,MemberStatus,ExpenseStatus,SplitMethod,Category,ConfirmStatus,SharePaymentStatus,PaymentStatus,PaymentMethod,EventType}.java
    dto/…  vo/…                             exactly the contract shapes above
  tongshe-server/src/main/java/com/tongshe/
    TongsheApplication.java
    config/{WebConfig,ClockConfig,JacksonConfig,OpenApiConfig,StorageConfig,TongsheProperties}.java
    web/{GlobalExceptionHandler,AuthInterceptor,RoomAccessInterceptor,CurrentUser,RoomContext,IdempotencyKey}.java
    controller/{AuthController,InviteController,RoomController,AttachmentController,ExpenseController,PaymentController,OverviewController}.java
    service/… service/impl/…                one interface+impl per controller area, plus
    service/impl/ExpensePermissions.java    R17
    service/impl/IdempotencyService.java
    service/impl/BootstrapRunner.java       R16
    storage/{ObjectStorage,S3ObjectStorage}.java
    mapper/*.java + resources/mapper/*.xml
  tongshe-server/src/main/resources/
    application.yml, application-dev.yml.example, db/migration/V1__init.sql
  tongshe-server/src/test/java/com/tongshe/
    support/{IntegrationTest,TestContainers,MutableClock,DbCleaner,Fixtures}.java
    …feature tests named in tasks
shared/split-cases.json                     split vectors used by both test suites
docker-compose.yml                          mysql:8.4 + minio for local dev
web/
  package.json, vite.config.ts, tsconfig*.json, index.html, scripts/screenshot.mjs
  src/main.tsx, src/App.tsx (routes), src/index.css (Tailwind @theme tokens)
  src/api/{client.ts,types.ts,keys.ts}, src/api/hooks/*.ts
  src/auth/{token.ts,AuthProvider.tsx,RequireAuth.tsx}
  src/lib/{money.ts,split.ts,dates.ts,draft.ts,syncStatus.ts}
  src/components/ui/*.tsx, src/components/layout/*.tsx, src/components/states/StateCard.tsx
  src/features/{auth,overview,expenses,payments,attachments,members}/*.tsx
  src/test/{setup.ts,server.ts,fixtures.ts}
```

---

## Backend

### Task 1: Strip takeout code, rename to Tongshe, upgrade to Boot 4.2 / Java 21

**Files:**
- Move: `sky-take-out/` → `server/`, `sky-common` → `tongshe-common`, `sky-pojo` → `tongshe-pojo`, `sky-server` → `tongshe-server`.
- Delete:
  - Takeout code: every class tied to Dish, Setmeal, Category, Order(s), ShoppingCart, AddressBook, Shop, Employee, Workspace, Report, WeChat, HttpClient, AliOss, JacksonObjectMapper, the admin/user JWT interceptors, PasswordConstant, StatusConstant, MessageConstant.
  - Their mappers, XML and tests, plus `test/HttpClientTest`, `test/SpringDataRedis`, and the untracked `sky-server/src/test/java/com/sky/test/`.
  - Legacy directories and files: `project-rjwm-admin-vue-ts/`, `mp-weixin/`, `nginx-1.20.2/`, `db/`, `docs/design/Tongshe-Figma-Design.zip`, `docs/superpowers/specs/2026-06-*`, `docs/superpowers/plans/2026-06-*`.
- Modify: `.gitignore` (drop the legacy-client block).
- Create: `server/tongshe-server/src/main/java/com/tongshe/TongsheApplication.java`, `server/tongshe-server/src/test/java/com/tongshe/support/{IntegrationTest,TestContainers,DbCleaner,MutableClock}.java`, `server/tongshe-server/src/main/resources/db/migration/V1__init.sql`, `docker-compose.yml`, `server/tongshe-server/src/main/resources/application-dev.yml.example`.
- Rewrite: `server/CLAUDE.md` (from `sky-take-out/CLAUDE.md`, describing the new layout, JDK 21 and Testcontainers).
- Test: `server/tongshe-server/src/test/java/com/tongshe/ApplicationContextTest.java`

**Interfaces:**
- Produces:
  - `abstract class IntegrationTest`: annotated `@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")`, with protected `MockMvc mvc`, `MutableClock clock`, and `JdbcTemplate jdbc`. `@BeforeEach` truncates every table except `flyway_schema_history`, then sets the clock to `2026-12-10T01:00:00Z`.
  - `MutableClock extends Clock`, with `setInstant(Instant)`, registered `@Primary` in test config.
  - `TestContainers`: static singleton MySQL 8.4 container with `@ServiceConnection` and a MinIO container. MinIO properties go in through `DynamicPropertyRegistry` as `tongshe.storage.endpoint/access-key/secret-key/bucket/region`.
  - `V1__init.sql` with every table from spec §4.8. Exact columns:
    - `user`: `id BIGINT PK AI, name VARCHAR(20), account VARCHAR(32) UNIQUE, password_hash VARCHAR(100), created_at DATETIME(3)`.
    - `room`: `id, apartment VARCHAR(40), building VARCHAR(20), room_no VARCHAR(20), timezone VARCHAR(40), created_at`.
    - `room_member`: `id, room_id, user_id, role VARCHAR(10), status VARCHAR(10), joined_at`, with `UNIQUE(room_id,user_id)`.
    - `room_invite`: `id, room_id, code CHAR(6) UNIQUE, expires_at, revoked TINYINT, created_by, created_at`.
    - `expense`: `id, room_id, code VARCHAR(16), title VARCHAR(40), category VARCHAR(12), total_amount DECIMAL(10,2), payer_id, occurred_on DATE, note VARCHAR(200), split_method VARCHAR(8), attachment_id NULL, version INT, status VARCHAR(8), void_reason VARCHAR(200) NULL, created_by, created_at, updated_at`, with `UNIQUE(room_id,code)`.
    - `expense_share`: `id, expense_id, expense_version INT, user_id, amount DECIMAL(10,2), confirm_status VARCHAR(10), payment_status VARCHAR(16)`, with `INDEX(expense_id, expense_version)`.
    - `payment`: `id, room_id, expense_id, share_id, payer_user_id, payee_user_id, amount DECIMAL(10,2), paid_at, method VARCHAR(8), attachment_id NULL, status VARCHAR(16), reject_reason VARCHAR(200) NULL, created_at, verified_at NULL`.
    - `expense_event`: `id, room_id, expense_id, actor_id, type VARCHAR(20), payload JSON, created_at`, with `INDEX(room_id, created_at)`.
    - `attachment`: `id, room_id, object_key VARCHAR(200), file_name VARCHAR(200), content_type VARCHAR(50), size BIGINT, uploaded_by, created_at`.
    - `idempotency_record`: `id, user_id, idem_key VARCHAR(64), request_hash CHAR(64), response_json MEDIUMTEXT, created_at`, with `UNIQUE(user_id, idem_key)`.
    - Engine InnoDB, `utf8mb4`.

- [ ] **Step 1: Install JDK 21 and confirm**

Run: `brew install openjdk@21 && $(brew --prefix openjdk@21)/bin/java -version`
Expected: `openjdk version "21.`

- [ ] **Step 2: Move and delete per the Files list; update `.gitignore`.** Use `git mv` for tracked paths and `rm -rf` for the untracked legacy dirs.

- [ ] **Step 3: Rewrite the poms**

- Parent: `spring-boot-starter-parent:4.2.0`, groupId `com.tongshe`, `<java.version>21</java.version>`, and modules `tongshe-common`, `tongshe-pojo`, `tongshe-server`.
- Server dependencies:
  - Starters: `spring-boot-starter-webmvc`, `-validation`, `-aop` (AspectJ), `-flyway`, `-data-redis`.
  - Libraries: `flyway-mysql`, `mysql-connector-j`, `mybatis-spring-boot-starter:4.1.0`, `pagehelper-spring-boot-starter:4.1.1`, `springdoc-openapi-starter-webmvc-ui:3.2.1`, `spring-security-crypto`, `io.jsonwebtoken:jjwt-api/impl/jackson:0.13.0`, and `software.amazon.awssdk:s3` via BOM `2.60.4`.
  - Test scope: `spring-boot-starter-test`, `spring-boot-testcontainers`, `org.testcontainers:testcontainers-junit-jupiter`, `testcontainers-mysql`, `testcontainers-minio`.
- Remove Druid (use HikariCP), POI, knife4j and fastjson.

- [ ] **Step 4: Rename packages** `com.sky` → `com.tongshe` across the kept classes (`Result`, `PageResult`, `BaseContext`, `AutoFill`/`AutoFillAspect`, `OperationType`, `JwtProperties`, `AWSOssProperties`, `RedisConfiguration`, `GlobalExceptionHandler`). Move `JwtUtil` and `AWSOssutil` to `tongshe-server` (Tasks 3 and 7 rewrite them). Then replace `javax.*` with `jakarta.*`. Change `AutoFillAspect` and `AutoFillConstant` to set only `setCreatedAt`/`setUpdatedAt(Instant)`, with the time taken from the injected `Clock`; drop the createUser/updateUser setters. Later tasks annotate insert/update mapper methods of `Expense` with `@AutoFill`.

- [ ] **Step 5: Write `application.yml`**

  - Properties: `server.port 8080`, `spring.datasource.url` from `${TONGSHE_DB_URL:jdbc:mysql://localhost:3306/tongshe?serverTimezone=UTC}`, plus the user and password env vars, `mybatis.mapper-locations classpath:mapper/*.xml`, `map-underscore-to-camel-case: true`, `tongshe.jwt.secret ${TONGSHE_JWT_SECRET}` (≥ 32 bytes), `tongshe.jwt.ttl 7d`, `tongshe.cors.allowed-origins ${TONGSHE_CORS_ORIGINS:http://localhost:5173}`, `tongshe.storage.*`, `tongshe.bootstrap.*`.
  - Profile `test` sets `tongshe.bootstrap.enabled=false` and a fixed JWT secret.
  - `TongsheApplication.main` calls `TimeZone.setDefault(TimeZone.getTimeZone("UTC"))` before `SpringApplication.run`.
  - `docker-compose.yml` runs `mysql:8.4` (db `tongshe`, port 3306) and `minio/minio` (ports 9000/9001, with a bucket created by an `mc` init container).

- [ ] **Step 6: Write `ApplicationContextTest extends IntegrationTest`**

  - `contextLoads_andFlywayCreatedTables`: assert that `jdbc.queryForList("SHOW TABLES", String.class)` contains all 10 table names.

- [ ] **Step 7: Run** `cd server && mvn -q verify`
Expected: BUILD SUCCESS, 1 test run. Docker must be running.

- [ ] **Step 8: Commit** `refactor: strip takeout code, rename to tongshe, upgrade to Spring Boot 4.2 / Java 21`

---

### Task 2: Error envelope, HTTP status mapping, JSON shape, CORS

**Files:**
- Create: `tongshe-common/.../exception/ErrorCode.java`, `AppException.java`; `tongshe-server/.../config/{WebConfig,ClockConfig,JacksonConfig,OpenApiConfig}.java`
- Modify: `Result.java` (add `errorCode`), `GlobalExceptionHandler.java`
- Test: `tongshe-server/src/test/java/com/tongshe/web/ErrorMappingTest.java` (uses a `@RestController` declared inside the test's `@TestConfiguration`)

**Interfaces:**
- Produces:
  - `enum ErrorCode { …contract list…; HttpStatus status(); String defaultMessage(); }`
  - `class AppException extends RuntimeException { AppException(ErrorCode code); AppException(ErrorCode code, String message); ErrorCode code(); }`
  - `Result.error(ErrorCode code, String msg)`
  - `@Bean Clock clock()` returning `Clock.systemUTC()`
  - BigDecimal is serialized as a JSON string via `JacksonConfig` (a Jackson 3 `JsonMapperBuilderCustomizer` adding a `BigDecimal` serializer that writes `setScale(2).toPlainString()`). `Instant` is written as ISO-8601 with `Z` and `LocalDate` as `yyyy-MM-dd`.
  - CORS mapping on `/api/**` uses the origins from `tongshe.cors.allowed-origins`, allows `Authorization` and `Idempotency-Key`, and exposes no cookies.

- [ ] **Step 1: Write failing tests**

```java
@Test void appException_mapsToStatusAndErrorCode()      // GET /api/_t/conflict → 409, $.code==0, $.errorCode=="VERSION_CONFLICT"
@Test void beanValidation_returns400Validation()        // POST /api/_t/valid {} → 400, $.errorCode=="VALIDATION", $.msg contains field name
@Test void unknownException_returns500WithoutStack()     // → 500, $.errorCode=="INTERNAL", body has no "Exception"
@Test void bigDecimal_serializedAsTwoDecimalString()    // GET /api/_t/money → $.data.amount == "248.60" (string)
@Test void instant_serializedIso()                       // → $.data.at == "2026-12-10T01:00:00Z"
@Test void cors_allowsConfiguredOrigin()                 // OPTIONS with Origin http://localhost:5173 → Access-Control-Allow-Origin echoed
```
Add `INTERNAL(500)` to `ErrorCode`.

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest=ErrorMappingTest` → FAIL.
- [ ] **Step 3: Implement.** In `GlobalExceptionHandler`, return `ResponseEntity<Result<?>>` with the status taken from `ErrorCode`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): error envelope with HTTP status mapping, JSON money/time shape, CORS`

---

### Task 3: Users, login, JWT auth interceptor, bootstrap

**Files:**
- Create:
  - pojo: `entity/User.java`, `vo/UserVO.java`, `vo/AuthResult.java`, `vo/MeVO.java`, `vo/RoomBriefVO.java`, `dto/LoginDTO.java`
  - server: `web/{AuthInterceptor,CurrentUser}.java`, `service/AuthService.java`, `service/impl/{AuthServiceImpl,JwtService,BootstrapRunner}.java`, `controller/AuthController.java`, `mapper/{UserMapper,RoomMapper,RoomMemberMapper}.java` + XML
  - Also create the `Room`/`RoomMember` entities here, because `/api/me` and bootstrap need them.
- Delete: old `JwtUtil`, `JwtProperties` (replaced by `JwtService` + `TongsheProperties`).
- Test: `AuthControllerTest`, `BootstrapRunnerTest`, `JwtServiceTest`

**Interfaces:**
- Produces:
  - `JwtService { String issue(long userId); Optional<Long> parse(String token); }` (HS256, claim `uid`, TTL from `tongshe.jwt.ttl`)
  - `CurrentUser.id(): long` (throws `AppException(UNAUTHORIZED)` when absent) and `CurrentUser.idOrNull(): Long`. Backed by the existing `BaseContext` ThreadLocal; cleared in `afterCompletion`.
  - `AuthInterceptor` registered on `/api/**`. It excludes `/api/auth/login`, `GET /api/invites/*` and `/api/invites/*/join`; the join endpoint still parses a token when present.
  - `PasswordEncoder` bean = `BCryptPasswordEncoder`.
  - `UserMapper { User findByAccount(String); User findById(long); void insert(User); }`
  - `RoomMapper { Room findById(long); void insert(Room); }`
  - `RoomMemberMapper { RoomMember findActive(long roomId, long userId); List<RoomBriefVO> findRoomsOfUser(long userId); int countActive(long roomId); void insert(RoomMember); }`. Task 4 adds `List<MemberVO> findActiveMembers(long roomId)`.

- [ ] **Step 1: Write failing tests**

```java
// AuthControllerTest
login_correctPassword_returnsTokenAndUser()          // seeded via Fixtures-like SQL: account "lin", pw "password123"
login_wrongPassword_returns401LoginFailed()          // $.errorCode=="LOGIN_FAILED", same message for unknown account
me_withoutToken_returns401()
me_withToken_listsActiveRoomsOnly()                  // one ACTIVE, one LEFT membership → rooms.length==1
me_withExpiredToken_returns401()                     // clock advanced 8 days
// JwtServiceTest
issueThenParse_roundTrips(); tamperedToken_parsesEmpty()
// BootstrapRunnerTest (enables tongshe.bootstrap.* via @TestPropertySource)
emptyDb_createsAdminRoomAndMembership()              // role ADMIN, timezone Asia/Shanghai, password verifies
nonEmptyDb_doesNothing()
missingAdminAccount_failsWithClearMessage()          // ApplicationContext fails; root cause message "tongshe.bootstrap.admin-account is required"
```
Add to test support: `Fixtures` with `long user(String name, String account)`, which inserts a user with BCrypt hash of `"password123"`; `long room()`; `void member(long roomId, long userId, Role role)`; and `String tokenFor(long userId)`. Later tasks extend `Fixtures`.

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest='AuthControllerTest,JwtServiceTest,BootstrapRunnerTest'` → FAIL.
- [ ] **Step 3: Implement.** `BootstrapRunner` is an `ApplicationRunner` and runs in a transaction.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): login, JWT auth, first-run bootstrap`

---

### Task 4: Room access guard, room view, invites, join/register

**Files:**
- Create:
  - server: `web/{RoomAccessInterceptor,RoomContext}.java`, `controller/{RoomController,InviteController}.java`, `service/{RoomService,InviteService}.java` + impls, `mapper/RoomInviteMapper.java` + XML
  - pojo: `entity/RoomInvite.java`, `vo/{RoomVO,MemberVO,InviteVO,InvitePreviewVO}.java`, `dto/JoinDTO.java`
- Test: `RoomAccessTest`, `InviteFlowTest`

**Interfaces:**
- Consumes: `CurrentUser`, `RoomMemberMapper`, `JwtService`, `Fixtures`.
- Produces:
  - `RoomContext.roomId(): long`, `RoomContext.role(): Role`, `RoomContext.timezone(): ZoneId`, set by `RoomAccessInterceptor` for `/api/rooms/{roomId}/**`.
  - `RoomContext.requireAdmin()` throws `FORBIDDEN_ACTION`.
  - `RoomService.today(): LocalDate` and `RoomService.currentMonth(): YearMonth`, both computed from `Clock` and `RoomContext.timezone()`.
  - `Fixtures.invite(roomId)`.

- [ ] **Step 1: Write failing tests**

```java
// RoomAccessTest
roomGuard_nonMember_forbidden()                     // 403 FORBIDDEN_ROOM
roomGuard_leftMember_forbidden()                    // status LEFT via jdbc update → 403
getRoom_member_returnsActiveMembersOrderedByJoin()  // LEFT member absent; myRole correct
// InviteFlowTest
createInvite_member_forbidden()                     // MEMBER → 403 FORBIDDEN_ACTION
createInvite_admin_returnsSixCharCodeFromAlphabet() // matches ^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$, expiresAt == now+7d
createInvite_revokesPrevious()                      // old code → preview 400 INVITE_INVALID
preview_expiredCode_invalid()                       // clock +7d+1s
join_withoutToken_registersAndReturnsToken()        // new user is MEMBER; token works on /api/me
join_withoutToken_missingFields_400Validation()
join_accountTaken_409()
join_withToken_addsExistingUser()
join_alreadyMember_409AlreadyMember()
join_passwordTooShort_400()                         // 7 chars
```

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest='RoomAccessTest,InviteFlowTest'` → FAIL.
- [ ] **Step 3: Implement** per R15.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): room membership guard, invites, join with registration`

---

### Task 5: Money parsing and split calculator (pure)

**Files:**
- Create: `tongshe-common/.../money/Money.java`, `tongshe-common/.../split/ShareCalculator.java`, `shared/split-cases.json`
- Test: `tongshe-common/src/test/java/com/tongshe/common/money/MoneyTest.java`, `.../split/ShareCalculatorTest.java`

**Interfaces:**
- Produces:
  - `Money.parse(String raw): BigDecimal`. It throws `AppException(INVALID_AMOUNT)` unless `raw` matches the Global Constraints regex and the value is > 0. Its result has scale 2.
  - `Money.format(BigDecimal): String` returns `"248.60"`.
  - `ShareCalculator.equal(BigDecimal total, Collection<Long> userIds): LinkedHashMap<Long, BigDecimal>`, keyed by ascending userId (R1).
  - `ShareCalculator.custom(BigDecimal total, Map<Long, BigDecimal> amounts): LinkedHashMap<Long, BigDecimal>`, which validates R2 and preserves ascending userId order.

- [ ] **Step 1: Create `shared/split-cases.json`**

```json
[
  {"total":"100.00","userIds":[1,2,3],"expected":{"1":"33.34","2":"33.33","3":"33.33"}},
  {"total":"248.60","userIds":[4,3,2,1],"expected":{"1":"62.15","2":"62.15","3":"62.15","4":"62.15"}},
  {"total":"10.00","userIds":[9,2,5],"expected":{"2":"3.34","5":"3.33","9":"3.33"}},
  {"total":"999999.99","userIds":[1,2,3,4,5,6,7],"expected":{"1":"142857.15","2":"142857.14","3":"142857.14","4":"142857.14","5":"142857.14","6":"142857.14","7":"142857.14"}},
  {"total":"0.02","userIds":[1,2,3],"error":"SHARE_TOO_SMALL"}
]
```

- [ ] **Step 2: Write failing tests**

- `ShareCalculatorTest.equal_matchesSharedCases`: a parameterized test that reads `../../shared/split-cases.json` relative to the module dir.
- `custom_sumMismatch_messageShowsShortfall`: the message equals `Shares add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).`
- `custom_sumOver_messageSaysOver`
- `custom_zeroShare_rejected`
- `MoneyTest.parse_rejects`: `"1e3","12.","0.5e1",".5","0","0.00","-1","1,000"," 12.50","1000000","12.345",""`, all `INVALID_AMOUNT`.
- `parse_accepts`: `"0.01"`, `"12.5"` → `12.50`, `"999999.99"`.

- [ ] **Step 3: Run** `mvn -q -pl tongshe-common test` → FAIL.
- [ ] **Step 4: Implement.** Use `long` cents arithmetic in `equal`.
- [ ] **Step 5: Run** the same command → PASS.
- [ ] **Step 6: Commit** `feat(common): money parsing and share calculator with shared split vectors`

---

### Task 6: Idempotency service

**Files:**
- Create: `service/impl/IdempotencyService.java`, `mapper/IdempotencyMapper.java` + XML, `entity/IdempotencyRecord.java`, `web/IdempotencyKey.java` (a helper that reads and validates the header)
- Test: `IdempotencyServiceTest`

**Interfaces:**
- Produces:
  - `IdempotencyKey.require(HttpServletRequest): String`. Missing header, or a value that is not a UUID → `IDEMPOTENCY_KEY_REQUIRED`.
  - `<T> T IdempotencyService.run(long userId, String key, Object request, Class<T> type, Supplier<T> action)`:
    1. `requestHash` = SHA-256 of the canonical JSON of `request`.
    2. If a record exists with the same hash → return its deserialized response without running `action`. A different hash → `IDEMPOTENCY_KEY_REUSED`.
    3. Otherwise run `action` and insert the record in the **same transaction** as the action (the caller's `@Transactional`).
    4. On a unique-key violation, the transaction rolls back and the call is retried once, now hitting step 2.

- [ ] **Step 1: Write failing tests**

- `sameKeySameBody_actionRunsOnce_returnsSameResult`: use an AtomicInteger counter, asserting count == 1 and equal results.
- `sameKeyDifferentBody_reused422`
- `differentUsersSameKey_independent`
- `actionThrows_noRecordStored_retryRunsAgain`

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest=IdempotencyServiceTest` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): idempotency records for write endpoints`

---

### Task 7: Attachments on private S3 (MinIO in tests)

**Files:**
- Create: `storage/{ObjectStorage,S3ObjectStorage}.java`, `config/StorageConfig.java`, `controller/AttachmentController.java`, `service/AttachmentService.java` + impl, `mapper/AttachmentMapper.java` + XML, `entity/Attachment.java`, `vo/AttachmentVO.java`
- Delete: old `AWSOssutil`, `AWSOssProperties`, `AWSPropertiesConfiguration`
- Test: `AttachmentControllerTest`

**Interfaces:**
- Produces:
  - `ObjectStorage { void put(String key, byte[] bytes, String contentType); URL presignGet(String key, Duration ttl, String downloadFileName); }`
    - It uses a single `S3Client` + `S3Presigner` bean.
    - When `tongshe.storage.endpoint` is set (MinIO), it overrides the endpoint and uses path-style access.
  - Object key: `rooms/{roomId}/{yyyy}/{uuid}.{ext}`.
  - Content type comes from magic bytes:
    - PNG `89 50 4E 47`, JPEG `FF D8 FF`, PDF `25 50 44 46`.
    - Anything else → `FILE_TYPE_NOT_ALLOWED`.
  - Size > 10 485 760 → `FILE_TOO_LARGE`. Also set `spring.servlet.multipart.max-file-size: 11MB`, and map `MaxUploadSizeExceededException` to `FILE_TOO_LARGE`.
  - `AttachmentService.requireInRoom(long attachmentId, long roomId): Attachment`. A wrong room → `NOT_FOUND`. Used by the expense and payment tasks.

- [ ] **Step 1: Write failing tests**

- `upload_png_storesPrivateObject_returnsVO`. Assert an anonymous HTTP GET on the raw MinIO object URL returns 403.
- `upload_heicOrTxt_rejectedFileType`: bytes `"hello"` with name `a.jpg` → 400 `FILE_TYPE_NOT_ALLOWED`.
- `upload_over10MB_rejectedTooLarge`
- `getUrl_member_returnsPresignedUrlValid10Min`: `expiresAt` = now + 10 min, and fetching the URL returns the bytes.
- `getUrl_otherRoomsAttachment_404`

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest=AttachmentControllerTest` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): private receipt storage with presigned access`

---

### Task 8: Create expense, expense detail, events, permissions

**Files:**
- Create:
  - pojo: `entity/{Expense,ExpenseShare,Payment,ExpenseEvent}.java`, enums, `dto/ExpenseUpsertDTO.java`, `vo/{ExpenseDetailVO,ShareVO,PaymentVO,EventVO,PermissionsVO}.java`
  - server: `controller/ExpenseController.java`, `service/ExpenseService.java` + `impl/ExpenseServiceImpl.java`, `service/impl/{ExpensePermissions,ExpenseCodeGenerator,ExpenseEventRecorder}.java`, `mapper/{ExpenseMapper,ExpenseShareMapper,PaymentMapper,ExpenseEventMapper}.java` + XML
- Test: `ExpenseCreateTest`, `ExpensePermissionsTest` (unit)

**Interfaces:**
- Consumes: `ShareCalculator`, `Money`, `IdempotencyService`, `AttachmentService.requireInRoom`, `RoomContext`, `RoomService.today()`.
- Produces:
  - `ExpenseService.create(ExpenseUpsertDTO): ExpenseDetailVO`
  - `ExpenseService.detail(long expenseId): ExpenseDetailVO`. An expense from another room → `NOT_FOUND`.
  - `ExpenseEventRecorder.record(long expenseId, EventType type, Map<String,Object> payload)`. The actor is the current user.
  - `ExpensePermissions.of(Expense, List<ExpenseShare>, List<Payment>, long userId): PermissionsVO` (R17). Later tasks extend the predicates but keep this signature.
  - `Fixtures.expense(roomId, creatorId, payerId, "248.60", List<Long> participants)` returns the expenseId; it goes through the service so all rules apply.

- [ ] **Step 1: Write failing tests**

```java
// ExpenseCreateTest
create_equalSplit_persistsSnapshotAndInitialStates()   // 100.00 over [lin(1),zhou(2),chen(3)], creator lin, payer lin:
                                                       // lin 33.34 CONFIRMED/ADVANCED, zhou 33.33 PENDING/UNPAID, chen 33.33 PENDING/UNPAID
create_codeIsPerRoomPerMonth()                          // two Dec expenses → E-202612-001, E-202612-002; a Nov one → E-202611-001
create_customSumMismatch_400WithMessage()
create_participantNotActiveMember_rejected()            // LEFT member as participant → 400 VALIDATION
create_payerNotActiveMember_rejected()
create_occurredOnTomorrowInRoomTz_rejected()            // clock 2026-11-30T16:30Z (Dec 1 Shanghai): occurredOn 2026-12-01 ok, 2026-12-02 → 400 VALIDATION
create_titleTooLong_400(); create_noParticipants_400()
create_withoutIdempotencyKey_400()
create_sameKeyTwice_onlyOneExpense()                    // count(expense)==1, same id returned
create_recordsCreatedEvent()                            // events[0].type=="CREATED", actorName "Lin Xiao"
detail_otherRoom_404()
// ExpensePermissionsTest (pure unit, no Spring)
pendingShareOwner_canConfirmAndDispute_cannotPay()
confirmedUnpaidNonPayer_canPay()
payer_cannotPayOwnShare()
creator_canEditAndVoid_nonCreator_cannot()
livePaymentExists_canEditAmountsFalse()
payee_seesPendingPaymentIdsInVerifiable()
voidExpense_allFalse()
```

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest='ExpenseCreateTest,ExpensePermissionsTest'` → FAIL.
- [ ] **Step 3: Implement** per R1–R4, R12 and R17. Code generation follows R12; retry once on `DuplicateKeyException`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): create expense with split snapshot, detail view, events`

---

### Task 9: Confirm and dispute my share

**Files:**
- Modify: `ExpenseController`, `ExpenseService(+Impl)`, `ExpenseShareMapper`
- Create: `dto/{ConfirmDTO,DisputeDTO}.java`
- Test: `ShareConfirmTest`

**Interfaces:**
- Produces: `ExpenseService.confirm(long expenseId, int version)` and `ExpenseService.dispute(long expenseId, int version, String reason)`, both returning `ExpenseDetailVO`.

- [ ] **Step 1: Write failing tests**

- `confirm_pendingShare_becomesConfirmed_eventRecorded`: `confirmedCount` 1 → 2.
- `confirm_withStaleVersion_returns409`: another user's PUT bumped the version first; use a direct jdbc `UPDATE expense SET version=version+1`.
- `confirm_notParticipant_403ForbiddenAction`
- `confirm_alreadyConfirmed_isNoOp`: the event count is unchanged.
- `dispute_pending_becomesDisputed_reasonInEventPayload`
- `dispute_emptyReason_400`
- `confirm_afterDispute_allowed`
- `allConfirmed_trueWhenEveryShareConfirmed`
- `confirm_voidExpense_409InvalidState`

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest=ShareConfirmTest` → FAIL.
- [ ] **Step 3: Implement** per R7 and R9.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): confirm and dispute expense shares with version check`

---

### Task 10: Edit expense (versioning, re-confirm, lock) and void

**Files:**
- Modify: `ExpenseController`, `ExpenseService(+Impl)`, mappers
- Create: `dto/{ExpenseUpdateDTO,VoidDTO}.java` (`ExpenseUpdateDTO` = `ExpenseUpsertDTO` fields + `version`)
- Test: `ExpenseEditTest`, `ExpenseVoidTest`

**Interfaces:**
- Produces: `ExpenseService.update(long expenseId, ExpenseUpdateDTO)` and `ExpenseService.voidExpense(long expenseId, String reason)`, both returning `ExpenseDetailVO`.

- [ ] **Step 1: Write failing tests**

```java
// ExpenseEditTest
edit_amount_bumpsVersion_resplits_resetsConfirmations()  // zhou had CONFIRMED → PENDING; creator CONFIRMED; old version rows still in DB
edit_titleOnly_keepsConfirmations_bumpsVersion()         // zhou stays CONFIRMED; code unchanged
edit_occurredOnToOtherMonth_keepsCode()
edit_payer_resplits_movesAdvanced()                      // new payer's share ADVANCED, old payer's UNPAID
edit_amountWithLivePayment_409ExpenseLocked()            // PENDING_VERIFY payment exists
edit_amountAfterRejectedPayment_allowed()
edit_staleVersion_409VersionConflict()
edit_byNonCreator_403()
edit_recordsUpdatedEventWithVersion()                    // payload {"version":2,"reconfirm":true}
// ExpenseVoidTest
void_byCreator_withReason_hidesFromDefaultList()          // detail.status VOID, voidReason stored
void_cancelsPendingPayments_keepsVerified()               // PENDING_VERIFY→CANCELLED (share→UNPAID); VERIFIED untouched
void_emptyReason_400(); void_byNonCreator_403()
void_thenConfirm_409InvalidState()
```

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest='ExpenseEditTest,ExpenseVoidTest'` → FAIL. Write the payment rows needed by these tests directly with jdbc; the payment endpoints come in Task 11.
- [ ] **Step 3: Implement** per R5, R6, R7 and R8.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): versioned expense edits with re-confirmation, lock after payment, void`

---

### Task 11: Record payment, verify, reject

**Files:**
- Create: `controller/PaymentController.java`, `service/PaymentService.java` + impl, `dto/{RecordPaymentDTO,RejectDTO}.java`
- Modify: `ExpenseController` (the `POST …/expenses/{id}/payments` route delegates to `PaymentService`), `PaymentMapper`, `ExpenseShareMapper` (conditional status update)
- Test: `PaymentFlowTest`

**Interfaces:**
- Consumes: `IdempotencyService.run`, `AttachmentService.requireInRoom`, `ExpenseEventRecorder`.
- Produces:
  - `PaymentService.record(long expenseId, RecordPaymentDTO): PaymentVO`
  - `PaymentService.verify(long paymentId): ExpenseDetailVO`
  - `PaymentService.reject(long paymentId, String reason): ExpenseDetailVO`
  - `ExpenseShareMapper.transition(long shareId, SharePaymentStatus from, SharePaymentStatus to): int`, which returns the number of rows updated.

- [ ] **Step 1: Write failing tests**

- `record_confirmedShare_createsPendingPayment_amountFromShare`: the body's amount is ignored (none sent); the result is 62.15 with payee Zhou Yu.
- `record_unconfirmedShare_409InvalidState`
- `record_payerOwnShare_403`
- `record_notAcknowledged_400`
- `record_sameKeyTwice_onePayment`
- `recordPayment_secondKeySameShare_rejected`: the second, different key → 409 `INVALID_STATE`, and `count(payment)` == 1.
- `record_staleVersion_409`
- `verify_byPayee_settlesShare_eventRecorded`
- `verify_byNonPayee_403`
- `verify_alreadyVerified_409`
- `reject_byPayee_withReason_shareBackToUnpaid_canPayAgain`
- `fullySettled_paymentStateSettled`: after every non-payer share is verified.

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest=PaymentFlowTest` → FAIL.
- [ ] **Step 3: Implement** per R10 and R11.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(server): offline payment recording with payee verification`

---

### Task 12: Ledger list, summary, overview

**Files:**
- Create: `controller/OverviewController.java`, `service/LedgerService.java` + impl, `vo/{ExpenseListItemVO,SummaryVO,OverviewVO}.java`, `dto/ExpenseQuery.java`, `mapper/LedgerMapper.java` + XML
- Test: `LedgerQueryTest`, `SummaryTest`, `OverviewTest`

**Interfaces:**
- Produces:
  - `LedgerService.list(ExpenseQuery): PageResult<ExpenseListItemVO>` (via PageHelper)
  - `LedgerService.summary(YearMonth month): SummaryVO`
  - `LedgerService.overview(): OverviewVO`

- [ ] **Step 1: Write failing tests.** These use a fixture that rebuilds the design's December sample for Room 602. Members are Lin Xiao (current user), Zhou Yu, Chen Yi and Xu Ning. Expenses:
  - Electricity 248.60, paid by Zhou, 2/4 confirmed.
  - Repairs 800.00, paid by Zhou, 3/4 confirmed (Lin's share pending).
  - Supplies 104.00, paid by Chen, all settled.
  - Water 96.00, paid by Xu, all settled.

```java
// SummaryTest
summary_designSample_matchesFigma()      // totalAmount 1248.60, expenseCount 4, perPerson 312.15, myShare 312.15,
                                         // mySettled 50.00, myToPay 262.15, myPendingVerify 0.00, outstandingToConfirmCount 2
summary_invariantHolds_afterPaymentSubmitted() // Lin pays electricity (after confirm): myToPay 200.00, myPendingVerify 62.15, sum still 312.15
summary_excludesVoid()
summary_defaultMonth_usesRoomTimezone()  // clock 2026-11-30T16:30Z → month "2026-12"
summary_emptyMonth_zeros()
// LedgerQueryTest
list_all_monthFilter_orderedByDateDesc()
list_toConfirm_ignoresMonth()            // includes a November pending share
list_unsettled_anyShareOutstanding()
list_search_byTitleSubstring()
list_includeVoidFalse_hidesVoid(); list_pagination_pageSize10()
list_myShareNullWhenNotParticipant()
// OverviewTest
overview_toConfirmAndToVerifyAndRecentAndActivity()  // toConfirm 2 items; zhou's overview shows toVerify after Lin pays; recent ≤5; activity newest first ≤10
```

- [ ] **Step 2: Run** `mvn -q -pl tongshe-server -am test -Dtest='LedgerQueryTest,SummaryTest,OverviewTest'` → FAIL.
- [ ] **Step 3: Implement** per R13 and R14.
- [ ] **Step 4: Run the full backend suite** `cd server && mvn -q verify` → BUILD SUCCESS.
- [ ] **Step 5: Commit** `feat(server): ledger list, monthly summary, room overview`

---

## Frontend

For every page task, the "match the design" step means the following:
- Call Figma MCP `get_design_context` and `get_screenshot` (fileKey `EHdHz2iu5xS9CcqL4pG1UL`) on the listed English node.
- Build the page from the project's own components and tokens; the generated code is a reference only.
- Capture `node web/scripts/screenshot.mjs <path> <out.png>` at 1440×1000 against `npm run dev` with MSW fixtures, and compare it with the Figma screenshot.
- Layout, spacing, colors, type sizes and copy must match. Only the data may differ.

### Task 13: Web scaffold, tokens, API client, auth state, test harness

**Files:**
- Create:
  - Project files: `web/package.json`, `vite.config.ts` (proxy `/api` → `http://localhost:8080`), `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`
  - API and auth: `src/api/{client.ts,types.ts,keys.ts}`, `src/auth/{token.ts,AuthProvider.tsx,RequireAuth.tsx}`
  - Libraries: `src/lib/{money.ts,split.ts,dates.ts,draft.ts,syncStatus.ts}`
  - Test harness: `src/test/{setup.ts,server.ts,fixtures.ts}`
  - `web/scripts/screenshot.mjs`, `web/.env.example` (`VITE_API_BASE_URL=`)
- Test: `src/lib/money.test.ts`, `src/lib/split.test.ts`, `src/lib/dates.test.ts`, `src/api/client.test.ts`

**Interfaces:**
- Produces:
  - `types.ts`: TypeScript types mirroring every contract shape and enum (amounts are `string`).
  - `apiFetch<T>(path: string, opts?: { method?, body?, idempotencyKey?, signal? }): Promise<T>`
    - Prefixes `import.meta.env.VITE_API_BASE_URL ?? ''` and adds `Authorization` from `token.get()`.
    - Unwraps `Result`. On failure it throws `class ApiError extends Error { status: number; errorCode: string }`.
    - On 401 it calls `token.clear()` and dispatches `window` event `tongshe:unauthorized`.
  - `token.get()/set()/clear()`, backed by localStorage key `tongshe.token`.
  - `AuthProvider` exposes `useAuth(): { me: MeVO | undefined, login(account, password), loginWithToken(token), logout() }`. `RequireAuth` redirects to `/login?next=…` and, on `tongshe:unauthorized`, navigates to `/login?expired=1`.
  - `money.ts`:
    - `formatMoney("1248.6")` → `"¥ 1,248.60"`.
    - `normalizeAmountInput(raw): string | null` trims, then applies the backend regex and `> 0`; it returns a 2-decimal string or null.
    - `sumAmounts(string[]): string`, computed in integer cents.
  - `split.ts`: `equalSplit(total: string, userIds: number[]): Record<number,string>` (throws `Error('SHARE_TOO_SMALL')`) and `remainderRecipient(total, userIds): number | null`, the userId that receives the extra cent(s) when the remainder is 1. That drives `Remainder ¥ 0.01 assigned to {name}.`; take this copy from Figma node 16:685.
  - `dates.ts`: `shortDate("2026-12-10")` → `"Dec 10"`; `longDate(instant, tz)` → `"Thursday, Dec 10"`; `monthLabel("2026-12")` → `"December 2026"`; `time(instant, tz)` → `"10:32"`. All via `Intl.DateTimeFormat('en-US', { timeZone })`.
  - `draft.ts`: `saveDraft(key, value)`, `loadDraft<T>(key)`, `clearDraft(key)` (sessionStorage `tongshe.draft.<key>`).
  - `syncStatus.ts`: a zustand-free tiny store, `useSyncStatus(): { ok: boolean; lastSuccessAt?: Date }`, updated from the QueryClient `QueryCache` `onSuccess`/`onError`.
  - `QueryClient` defaults: `refetchOnWindowFocus: true`, `refetchInterval: 60_000`, `retry: 1`.
  - Theme: in `index.css`, `@theme` defines `--color-bg #F5F7F4`, `--color-paper #FFFFFF`, `--color-nav #173C34`, `--color-green #26715C`, `--color-ink #23382F`, `--color-muted #68766F`, `--color-line #E3E9E2`, `--color-mint #E8F2EB`, `--color-amber #A46114`, `--color-sand #FCF2DE`, `--color-red #B7483D`, `--color-rose #FCECE8`, `--color-blue #426A91`, `--color-ice #ECF2F8`, `--color-gray #EFF2EF`, `--color-nav-muted #ACC3B9`, `--color-orange #E5AC65`, and `--radius-input 8px`, `--radius-panel 14px`, `--radius-badge 6px`. The font family is the one Figma's English text styles use (check with `get_design_context` on node `16:202`), followed by `"PingFang SC", "Noto Sans SC", system-ui, sans-serif`.
  - Test harness: Vitest jsdom + RTL. `src/test/server.ts` is an MSW `setupServer` with default handlers built from `fixtures.ts`, which holds the December 602 sample from Task 12.

- [ ] **Step 1: Scaffold** with `npm create vite@latest web -- --template react-ts`, then install `react-router @tanstack/react-query react-hook-form zod @hookform/resolvers @radix-ui/react-{dialog,select,popover,checkbox,tabs,toast,tooltip} lucide-react tailwindcss @tailwindcss/vite` and dev `vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom msw playwright`.

- [ ] **Step 2: Write failing tests**

- `split.test.ts` reads `../../shared/split-cases.json` and asserts `equalSplit` matches every case; the error case throws `SHARE_TOO_SMALL`.
- `money.test.ts`:
  - Rejects `["1e3","12.",".5","0.00","1,000","1000000","12.345","-1",""]` → null.
  - Accepts `" 12.50 "` → `"12.50"` and `"7"` → `"7.00"`.
  - `formatMoney("999999.99")` → `"¥ 999,999.99"`.
  - `sumAmounts(["33.34","33.33","33.33"])` → `"100.00"`.
- `dates.test.ts`: `longDate("2026-11-30T16:30:00Z","Asia/Shanghai")` → `"Tuesday, Dec 1"`.
- `client.test.ts`:
  - On a 409 envelope it throws `ApiError` with `status 409, errorCode 'VERSION_CONFLICT'`.
  - It sends the `Idempotency-Key` header when given.
  - A 401 clears the token and fires `tongshe:unauthorized`.

- [ ] **Step 3: Run** `cd web && npx vitest --run` → FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npx vitest --run && npm run build` → PASS.
- [ ] **Step 6: Commit** `feat(web): scaffold, design tokens, API client, auth, test harness`

---

### Task 14: UI primitives, app shell, state cards

**Files:**
- Create:
  - Primitives: `src/components/ui/{Button,Badge,Input,Field,Select,Checkbox,Dialog,Toast,Tabs,Avatar,Panel,Tooltip}.tsx`
  - Layout: `src/components/layout/{AppShell,Sidebar,TopBar,Footer,SyncStatus,RoomSwitcher}.tsx`, `src/api/hooks/useRoom.ts`
  - State cards: `src/components/states/StateCard.tsx`
- Test: `src/components/layout/Sidebar.test.tsx`, `src/components/states/StateCard.test.tsx`, `src/components/layout/SyncStatus.test.tsx`

**Interfaces:**
- Produces:
  - `Button` variants `primary | secondary | ghost | soft`, with `loading` prop (shows `Submitting…`, disabled).
  - `Badge` tones `green | amber | gray | blue | red`.
  - `StatusBadge({ kind: 'confirm'|'payment'|'expense', ... })` maps each enum to its Figma label and tone:
    - Confirm: `PENDING` → "Pending" (amber), `CONFIRMED` → "Confirmed" (green), `DISPUTED` → "Concern raised" (red).
    - Payment: `UNPAID` → "Unpaid" (gray), `PENDING_VERIFY` → "Awaiting verification" (amber), `SETTLED` → "Settled" (green), `ADVANCED` → "Paid upfront" (blue).
    - Expense: `k/n confirmed` (amber) or `All confirmed` (green).
    - Check exact strings against nodes 16:528 and 16:916; Figma wins.
  - `AppShell` = Sidebar + TopBar + `<Outlet/>` + Footer; it uses `roomId` from the route and `RoomVO` from `useRoom(roomId)`.
  - `StateCard({ preset })`, with presets `noRoomAccess | sessionExpired | noExpenses | shareMismatch | uploadFailed | expenseUpdated | submitFailed` and the copy and actions from node `16:262`.

- [ ] **Step 1: Write failing tests**

- `Sidebar.test`: Overview, Expenses and Room & members are links. Shared purchases, Repairs and Monthly reports are `aria-disabled="true"`, and hovering Repairs shows the tooltip `Coming in phase 2`.
- `SyncStatus.test`: shows `Synced` when ok; after a query error it shows `Connection lost · Last updated 10:32` plus a refresh button that calls `queryClient.invalidateQueries()`. Check the copy against Figma states node 16:262 ("Live connection lost").
- `StateCard.test`: the `expenseUpdated` preset renders its title and a primary action that calls `onAction`.
- `AppShell.test` (`src/components/layout/AppShell.test.tsx`):
  - When `GET /api/rooms/1` returns 403 `FORBIDDEN_ROOM`, the content area renders the `noRoomAccess` card.
  - The footer reads `Tongshe / Qinghe Residence · Building 3, Room 602` and `December 2026`, with no `Sample data`.

- [ ] **Step 2: Run** `npx vitest --run src/components` → FAIL.
- [ ] **Step 3: Implement**; match the design for the sidebar, header and footer using node `16:380`, and the state cards using node `16:262`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): UI primitives, app shell, state cards`

---

### Task 15: Login and Join (with registration)

**Files:**
- Create: `src/features/auth/{LoginPage,JoinPage,RegisterFields}.tsx`, `src/api/hooks/useInvite.ts`
- Modify: `src/App.tsx` routes `/login`, `/join`, `/` (redirects to the first room or to `/join`)
- Test: `src/features/auth/LoginPage.test.tsx`, `JoinPage.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `apiFetch`, `Button`, `Input`, `Field`.
- Produces: after login or join, navigate to `next` or to `/rooms/{roomId}`.

- [ ] **Step 1: Write failing tests**

- Login:
  - Valid credentials navigate to `/rooms/1`.
  - `LOGIN_FAILED` shows an inline error under the form.
  - `?expired=1` shows the Session expired banner.
  - `Forgot password?` opens a dialog with `Ask your room admin to reset your password.`
- Join:
  - Typing `QH6028` (uppercased automatically) previews `Qinghe Residence · Building 3 · Room 602`, plus the admin and member count.
  - When logged out, the registration fields (Name, Phone or student ID, Password, Confirm password) appear.
  - Password mismatch shows a field error.
  - Submit stores the token and navigates to the room.
  - `INVITE_INVALID` shows `This invite code is invalid or has expired.`
  - When logged in, no registration fields appear.

- [ ] **Step 2: Run** `npx vitest --run src/features/auth` → FAIL.
- [ ] **Step 3: Implement**; match the design for nodes `16:320` and `16:358`. The registration fields sit between the room card and the join button, in the same field style.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): login and join-with-invite pages`

---

### Task 16: Room overview

**Files:**
- Create: `src/features/overview/{OverviewPage,LedgerCard,TodayTasks,RecentExpenses,ActivityFeed}.tsx`, `src/api/hooks/useOverview.ts`
- Test: `src/features/overview/OverviewPage.test.tsx`

**Interfaces:**
- Consumes: `OverviewVO`, `formatMoney`, `longDate`, `StatusBadge`, `StateCard`.

- [ ] **Step 1: Write failing tests** with the MSW December fixture:
  - Heading `Good morning, Lin Xiao`, using a greeting by hour in the room tz: morning before 12, afternoon before 18, evening otherwise.
  - Subline `Thursday, Dec 10. You have 2 expense shares to confirm.`
  - Card shows `¥ 1,248.60`, `4 shared expenses / My share ¥ 312.15`, `Settled ¥ 50.00` and `To pay ¥ 262.15`.
  - Today's tasks lists `Electricity share pending`-style items, which link to each expense.
  - Recent shows 4 rows.
  - Activity shows newest first.
  - An empty room renders the `noExpenses` state card with `Add your first expense`.

- [ ] **Step 2: Run** `npx vitest --run src/features/overview` → FAIL.
- [ ] **Step 3: Implement**; match the design for node `16:380`. Repair items in Today's tasks are omitted in phase 1.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): room overview page`

---

### Task 17: Expense ledger

**Files:**
- Create: `src/features/expenses/{LedgerPage,LedgerStats,LedgerTable,MonthSelect}.tsx`, `src/api/hooks/useExpenses.ts`
- Test: `src/features/expenses/LedgerPage.test.tsx`

**Interfaces:**
- Consumes: `GET …/expenses`, `GET …/expenses/summary`.
- Produces: `MonthSelect` (Radix Select over the last 24 months, labels like `2026 Dec`; follow Figma 16:528 for the format), reused by nothing else.
- URL state is held in search params: `tab`, `month`, `q`, `page`.

- [ ] **Step 1: Write failing tests**

- The three stat cards show `¥ 1,248.60` / `4 expenses · ¥ 312.15 per person`, `2` to confirm, and `¥ 262.15` to pay.
- Tabs: `To confirm 2` sends `tab=toConfirm` and disables the month select; `Unsettled` sends `tab=unsettled`.
- Searching debounces at 300 ms and sends `q`.
- Rows show code and recorder, category badge, total, my share (or `—`), confirm badge, payment badge, and a `View` link.
- Pagination `Next` sends `page=2`.
- The "Export" button is absent.
- `Show voided` toggles `includeVoid=true`, and void rows render with a `Voided` gray badge.

- [ ] **Step 2: Run** `npx vitest --run src/features/expenses/LedgerPage` → FAIL.
- [ ] **Step 3: Implement**; match the design for node `16:528`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): expense ledger with tabs, month filter, search, pagination`

---

### Task 18: Expense form (create/edit) with live split preview and upload

**Files:**
- Create:
  - Expense form: `src/features/expenses/{ExpenseFormPage,SplitPreview,ExpenseCreatedPage}.tsx`, `src/features/expenses/expenseSchema.ts`
  - Uploads: `src/features/attachments/AttachmentUpload.tsx`, `src/api/hooks/useUpload.ts`
- Test: `src/features/expenses/ExpenseFormPage.test.tsx`, `SplitPreview.test.tsx`

**Interfaces:**
- Consumes: `equalSplit`, `remainderRecipient`, `normalizeAmountInput`, `sumAmounts`, `saveDraft`/`loadDraft`.
- Produces: routes `/rooms/:roomId/expenses/new`, `/rooms/:roomId/expenses/:id/edit`, `/rooms/:roomId/expenses/:id/created`. The query `?copyFrom=<id>` prefills the form from another expense (used by the Void flow in Task 19).

- [ ] **Step 1: Write failing tests**

- `SplitPreview`:
  - 100.00 across Lin, Zhou and Chen shows 33.34 / 33.33 / 33.33, the `Remainder ¥ 0.01 assigned to Lin Xiao.` note, and `Total ¥ 100.00`.
  - Unchecking Xu shows `Not included`.
  - Custom mode with a sum of 99.99 shows the `shareMismatch` message and disables submit.
- Form:
  - Payer defaults to me and lists active members only.
  - All active members are checked by default.
  - An occurred date later than today (room tz) is rejected.
  - Submit sends one `POST` with an `Idempotency-Key` header, and the key stays the same across a retry after a network error.
  - The button shows `Submitting…` while the request is pending.
  - Success navigates to `/created`.
- Upload: a 10.5 MB file shows the `uploadFailed` card (`File is over 10 MB…`), and the other fields keep their values.
- Edit:
  - Loads the expense and sends `PUT` with `version`.
  - Shows the note `Changing the amount, payer or participants asks everyone to confirm again.`
  - A 409 `VERSION_CONFLICT` shows the `expenseUpdated` card with `View latest`.
  - A 409 `EXPENSE_LOCKED` shows `This expense has payments. Void it and add a corrected one.`
  - When `permissions.canEditAmounts` is false, the amount, payer, split and participant inputs are disabled.
- Session expiry: a 401 during submit saves a draft. Reopening the form after login restores it, and the draft is cleared on success.

- [ ] **Step 2: Run** `npx vitest --run src/features/expenses/ExpenseFormPage src/features/expenses/SplitPreview` → FAIL.
- [ ] **Step 3: Implement**; match the design for nodes `16:685` (form) and `16:834` (created). Generate the idempotency key with `crypto.randomUUID()` once per form mount.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): add/edit expense with live split preview and receipt upload`

---

### Task 19: Expense detail (confirm, dispute, verify/reject, edit, void)

**Files:**
- Create: `src/features/expenses/{ExpenseDetailPage,ShareTable,EventTimeline,DisputeDialog,VoidDialog,RejectDialog,ReceiptCard}.tsx`, `src/api/hooks/useExpense.ts`
- Test: `src/features/expenses/ExpenseDetailPage.test.tsx`

**Interfaces:**
- Consumes: `ExpenseDetailVO`, especially `permissions`. All mutations invalidate `['expense', id]`, `['expenses']`, `['overview']` and `['summary']`.
- Produces: route `/rooms/:roomId/expenses/:id`.

- [ ] **Step 1: Write failing tests**

- Pending share:
  - Shows `Confirm my ¥ 62.15 share` and `Raise a concern`.
  - Confirm sends `{version}`, after which the page shows the confirmed state; compare with Figma 16:1048 for the success treatment.
  - A stale 409 shows the `expenseUpdated` card.
- Raise a concern: the dialog requires a reason, and the event then appears in the timeline.
- Confirmed and unpaid: shows `Record payment`, linking to `/pay`.
- Payee view: a pending-verification row shows `Verify received` and `Reject`. Reject requires a reason.
- Creator view:
  - `Edit` links to `/edit`.
  - `Void` opens a dialog with a required reason. After voiding, the page shows a banner telling members to settle any refunds in WeChat directly, plus a `Copy as new expense` button that links to `/expenses/new?copyFrom=<id>`.
  - Write the banner copy in the Figma tone, e.g. `This expense was voided: <reason>. Settle any payments already made directly in WeChat.`
- The `Remind` button is absent.
- The receipt card's `View original receipt` links to `/rooms/:roomId/attachments/:attachmentId`.

- [ ] **Step 2: Run** `npx vitest --run src/features/expenses/ExpenseDetailPage` → FAIL.
- [ ] **Step 3: Implement**; match the design for nodes `16:916` and `16:1048`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): expense detail with confirm, concern, verify/reject, edit and void`

---

### Task 20: Record payment, payment submitted, receipt viewer

**Files:**
- Create: `src/features/payments/{PaymentFormPage,PaymentSubmittedPage}.tsx`, `src/features/attachments/ReceiptPage.tsx`
- Test: `src/features/payments/PaymentFormPage.test.tsx`, `src/features/attachments/ReceiptPage.test.tsx`

**Interfaces:**
- Produces: routes `/rooms/:roomId/expenses/:id/pay`, `/rooms/:roomId/expenses/:id/paid`, `/rooms/:roomId/attachments/:attachmentId`.

- [ ] **Step 1: Write failing tests**

- Payment form:
  - Shows `December electricity · My share` and `¥ 62.15`, plus the amber notice naming the payee.
  - The payee and amount fields are read-only.
  - Method defaults to `WeChat transfer (external)`.
  - Submit stays disabled until the acknowledgement checkbox is ticked.
  - The POST carries `version` and an `Idempotency-Key`.
  - Success navigates to `/paid`, which shows `¥ 62.15, awaiting payee confirmation` and the `Awaiting verification` badge (exact copy from 16:1414).
  - A 409 `INVALID_STATE` shows `This share can't be paid right now.` with a link back to the expense.
- Receipt page:
  - An image renders `<img>` with the presigned URL.
  - A PDF renders `<iframe>`.
  - A download button is present.
  - It refetches the URL on mount; URLs are never cached past `expiresAt`.

- [ ] **Step 2: Run** `npx vitest --run src/features/payments src/features/attachments` → FAIL.
- [ ] **Step 3: Implement**; match the design for nodes `16:1312`, `16:1414` and `16:3062`. The "Notifications" link on the submitted page is rendered disabled (phase 3).
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): record offline payment, submitted state, receipt viewer`

---

### Task 21: Room & members with invite dialog

**Files:**
- Create: `src/features/members/{MembersPage,InviteDialog}.tsx`, `src/api/hooks/useInvites.ts`
- Test: `src/features/members/MembersPage.test.tsx`

- [ ] **Step 1: Write failing tests**

- The member list shows names, role badges (`Room admin` / `Member`) and role descriptions from Figma 16:2954.
- `Invite roommates` is visible only to ADMIN.
- The dialog shows the current code (or generates one if there is none), the expiry date and a `Copy` button (clipboard mock).
- `Generate new code` asks for confirmation, then shows the new code.
- The `Room boundaries` card is present. Its `View access examples` button is hidden in phase 1.

- [ ] **Step 2: Run** `npx vitest --run src/features/members` → FAIL.
- [ ] **Step 3: Implement**; match the design for node `16:2954`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat(web): room members page with invite codes`

---

### Task 22: Docs, end-to-end verification against the real backend

**Files:**
- Rewrite: `Readme.md` (Tongshe overview, architecture, local setup: `docker compose up -d`, backend run with env vars, `cd web && npm run dev`, bootstrap properties, test commands; no deployment section yet)
- Modify: `server/CLAUDE.md` if commands changed; add a root `CLAUDE.md` pointing to `server/` and `web/`

- [ ] **Step 1: Run all suites**

Run: `cd server && mvn -q verify && cd ../web && npx vitest --run && npm run build`
Expected: all green.

- [ ] **Step 2: Start the full stack locally.**
  1. Run `docker compose up -d`.
  2. Start the backend with `tongshe.bootstrap.enabled=true` and admin `Lin Xiao`/`lin`/`password123`, Room `Qinghe Residence · Building 3 · 602`.
  3. Run `npm run dev`.

- [ ] **Step 3: Walk the two-person flow in two browser profiles**, screenshotting each page with `scripts/screenshot.mjs`:
  1. Lin logs in, opens Room & members and generates an invite.
  2. Zhou joins via the invite with registration.
  3. Zhou adds `December electricity 248.60` with a PNG receipt, split equally across Lin and Zhou.
  4. Lin sees it in Today's tasks, confirms, records the payment, and sees `Awaiting verification`.
  5. Zhou verifies; the share and the summary show Settled.
  6. Zhou edits the title (Lin's confirmation stays), then tries to edit the amount and gets the locked message.
  7. Zhou voids it with a reason; the banner and copy-as-new work.
  8. A stale-tab confirm shows `Expense updated`.

Expected: every step behaves as described. The overview and ledger numbers agree, and the screenshots match the Figma English nodes listed in the tasks.

- [ ] **Step 4: Commit** `docs: Tongshe readme and local setup`

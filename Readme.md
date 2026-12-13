# Tongshe (同舍)

Tongshe is a shared-expense app for people who live in the same dorm room. Roommates record shared bills, confirm their shares, and record and verify repayments, so everyone can see who owes what.

**Payments happen in WeChat, never in-app.** Tongshe never moves money. A roommate pays the payer outside the app (WeChat, Alipay or cash), records that payment here, and the payee verifies that the money arrived. Because the app tracks real money, treat its data accordingly (see [Local setup](#local-setup)).

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Accounts and room invites, shared expenses with equal or custom splits, share confirmation and disputes, receipts, recording and verifying offline payments, voiding and copying expenses, overview and ledger | Done |
| 2 | Shared purchases (expenses with item lines and a purchases page), repair tickets (board, report form with photos, status steps, reopen and accept) and repair costs linked to tickets | Done |
| 3 | Member management (leave, remove, admin handover, password reset): done. Notifications and further room features: planned | In progress |

## Members

A member can leave a room, and the admin can remove another member, only once that person has nothing open: no share they still owe or have paid but not had verified, and no money roommates still owe or have yet to be verified on expenses they paid or recorded. If something is open, the dialog lists those expenses with links, and the server refuses with `MEMBER_NOT_SETTLED`. Past shares and confirmations are kept. The admin cannot leave without handing over: "Make admin" turns another member into the admin and the current admin into a member. An admin can reset a roommate's password: the app shows a temporary password once, the admin sends it in WeChat, and the roommate is signed out everywhere and must choose a new password after signing in with it.

## Architecture

- **Backend** (`server/`): Spring Boot 4.2 on Java 21, MyBatis, Flyway migrations on MySQL 8.4. Every HTTP API path starts with `/api` and returns a `Result<T>` envelope. Receipts go to S3, or to local disk under the `local-storage` profile.
- **Web** (`web/`): React, TypeScript, Vite, Tailwind, TanStack Query. In development, Vite proxies `/api` and `/local-files` to the backend on port 8080.
- **Shared** (`shared/`): fixtures used by both sides, such as the split-calculation cases.

```
server/                Maven multi-module backend (see server/CLAUDE.md)
  tongshe-common/      envelopes, exceptions, configuration properties
  tongshe-pojo/        entities, DTOs, VOs, enums
  tongshe-server/      application, controllers, services, mappers, migrations
web/                   React client (src/, scripts/)
shared/                cross-stack test fixtures
docs/                  design notes
docker-compose.yml     local MySQL
```

## Local setup

### Prerequisites

- JDK 21 (any distribution, for example Temurin). A newer default `java` will not do; point `JAVA_HOME` at a JDK 21.
- Maven 3.9 or newer (there is no Maven wrapper)
- Node 24 and npm
- Docker, for local MySQL and for the backend tests

### 1. Database

```bash
docker compose up -d
```

This starts MySQL 8.4 on port 3306 with a persistent volume. The database username and password are the values set in `docker-compose.yml` (development-only); use them for `TONGSHE_DB_USERNAME` and `TONGSHE_DB_PASSWORD`, or for `application-dev.yml`.

### 2. Backend

Choose one way to configure it.

**Option A: a dev profile file.** Copy the example (the copy is git-ignored) and edit it:

```bash
cd server
cp tongshe-server/src/main/resources/application-dev.yml.example tongshe-server/src/main/resources/application-dev.yml
mvn -q install -DskipTests
mvn -pl tongshe-server spring-boot:run -Dspring-boot.run.profiles=dev
```

**Option B: environment variables.** Every setting maps to a `TONGSHE_*` variable (see `application.yml`):

```bash
cd server
export TONGSHE_DB_USERNAME=tongshe
export TONGSHE_DB_PASSWORD=<database password>
export TONGSHE_JWT_SECRET=<random secret, at least 32 bytes>
export TONGSHE_BOOTSTRAP_ADMIN_NAME=<your name>
export TONGSHE_BOOTSTRAP_ADMIN_ACCOUNT=<your login>
export TONGSHE_BOOTSTRAP_ADMIN_PASSWORD=<your own strong password>
export TONGSHE_BOOTSTRAP_APARTMENT=<apartment name>
export TONGSHE_BOOTSTRAP_BUILDING=<building>
export TONGSHE_BOOTSTRAP_ROOM_NO=<room number>
mvn -q install -DskipTests
mvn -pl tongshe-server spring-boot:run
```

On first start with an empty user table, the backend creates the admin and the room from the bootstrap variables. `TONGSHE_BOOTSTRAP_TIMEZONE` sets the room time zone (default `Asia/Shanghai`). The bootstrap admin must satisfy the same limits as registration: the account is 3–32 letters or digits, and the password is 8–64 characters and at most 72 UTF-8 bytes. Roommates join afterwards with an invite code that the admin generates on the Room & members page.

**Choose your own admin password and JWT secret.** This app handles real money and real people's debts, so do not reuse the placeholders above or any shared example value, and never commit them.

**No S3?** Run with the `local-storage` profile (add it to `SPRING_PROFILES_ACTIVE`, or combine it with `dev` as `dev,local-storage`). Receipts are then stored on disk under `TONGSHE_STORAGE_LOCAL_DIR` (default `./.local-storage`, git-ignored) and served through short-lived, signed `/local-files/...` URLs. Without that profile the backend uses S3 (`TONGSHE_STORAGE_*`).

API docs are served at `http://localhost:8080/swagger-ui.html`.

### 3. Web

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173 and sign in as the admin you configured.

## Tests

```bash
# Backend: unit and integration tests. Docker must be running (Testcontainers starts MySQL 8.4).
cd server && mvn -q verify

# Web: unit and component tests, type-check and production build, lint
cd web && npx vitest --run && npm run build && npm run lint
```

### End-to-end walkthrough

`npm run walkthrough` (in `web/`) drives the whole two-roommate flow in a real browser through Playwright: invite, join, add an expense with a receipt, confirm, record a payment, verify, edit, void, copy, a stale-tab conflict, a shared purchase with three items, a repair ticket from report to accepted (progress, reopen, linked repair cost, no withdraw once completed), member management (leave blocked by open expenses, settle, leave, rejoin through a new invite, admin password reset with a forced password change, and a round trip of the admin role), and a cross-check of the overview and ledger numbers against `GET /api/rooms/{id}/expenses/summary`. It asserts at every step and exits non-zero on the first failure. Screenshots go to `web/.walkthrough/` (override with `WALKTHROUGH_OUT`).

It needs the real stack, not mocks:

- an **empty** database (the script registers a second user once) with the backend on port 8080, started with the `local-storage` profile and these exact first-run bootstrap values, which the script asserts:
  - admin name `Lin Xiao`, account `lin`, password `password123` (the account and password can be overridden with `WALKTHROUGH_LIN_ACCOUNT` and `WALKTHROUGH_LIN_PASSWORD`);
  - apartment `Qinghe Residence`, building `Building 3`, room `602`, time zone `Asia/Shanghai`;
- the web app on port 5173 via `npm run dev` (override with `WALKTHROUGH_BASE_URL`), with `VITE_USE_MSW` unset;
- Playwright browsers installed (`npx playwright install chromium`).

Use a throwaway database for this, not the one that holds your real data, for example `docker run --rm -d -p 3307:3306 --tmpfs /var/lib/mysql -e MYSQL_DATABASE=tongshe -e MYSQL_USER=tongshe -e MYSQL_PASSWORD=<password> -e MYSQL_ROOT_PASSWORD=<password> mysql:8.4`, and point the backend at it with `TONGSHE_DB_URL=jdbc:mysql://localhost:3307/tongshe?serverTimezone=UTC` (with `TONGSHE_DB_USERNAME` and `TONGSHE_DB_PASSWORD` for that container).

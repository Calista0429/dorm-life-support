# CLAUDE.md

Tongshe (同舍) is a dorm shared-expense app. Payments happen in WeChat, never in-app; the app only records and verifies them. See `Readme.md` for setup.

- `server/`: Spring Boot 4.2 / Java 21 backend (Maven multi-module). Read `server/CLAUDE.md` first. Use a JDK 21 and run from `server/`: `mvn -q verify` (needs Docker).
- `web/`: React + Vite client. From `web/`: `npm run dev`, `npx vitest --run`, `npm run build`, `npm run lint`, and `npm run walkthrough` (end-to-end against a real backend and an empty database; see `Readme.md`).
- `shared/`: fixtures shared by both sides (`split-cases.json`).
- `docker-compose.yml`: local MySQL (`docker compose up -d`).

Never read, edit or commit `server/tongshe-server/src/main/resources/application-dev.yml`; it is git-ignored and holds secrets.

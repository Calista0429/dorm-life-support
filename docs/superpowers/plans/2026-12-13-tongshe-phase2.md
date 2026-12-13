# Tongshe Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add shared purchases (an expense with optional item lines) and repair tickets (report → accept → start → review → done, with photos, a progress timeline and linked repair costs) to the live Tongshe app, plus the small phase 1 follow-ups.

**Architecture:**
- **No new money tables.** A purchase *is* an `expense`; `expense_item` only describes what was bought. Shares, confirmation, payment, verification and voiding are phase 1 code paths, untouched except where items and `repair_id` are threaded through.
- **Repairs.** These are new tables `repair_ticket`, `repair_photo` and `repair_update` behind a new `RepairController` → `RepairService` → MyBatis mappers stack, in the phase 1 layering. One pure class, `RepairRules`, owns the state machine and the permission predicates, and both the service checks and the detail page's `permissions` flags use it.
- **Web.** New feature folders `web/src/features/purchases` and `web/src/features/repairs`, built on the existing primitives, API client, TanStack Query hooks and state cards.

**Tech Stack:** Unchanged from phase 1 (Spring Boot 4.2 / Java 21 / MyBatis / Flyway / MySQL 8.4 / Testcontainers; React 19 / Vite / TS / Tailwind 4 / Radix / TanStack Query / zod / Vitest + MSW / Playwright walkthrough). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-tongshe-phase2-design.md`. It builds on `docs/superpowers/specs/2026-12-11-tongshe-phase1-design.md`, and the phase 1 plan's API conventions and domain rules R1–R17 (`docs/superpowers/plans/2026-12-11-tongshe-phase1.md`) still hold.

## Global Constraints

- **Phase 1 still binding.** Every Global Constraint of the phase 1 plan still applies: English-only copy, money as 2-decimal strings matching `^(0|[1-9]\d{0,5})(\.\d{1,2})?$`, UTC `Instant`s, the room timezone from the `Clock`, the `Result`/`PageResult` envelope, the `/api` prefix and the visual tokens. Two exceptions:
  - The "No Redis" rule is unchanged: phase 2 business logic must not depend on Redis.
  - The nav rule is replaced by the next line.
- **Nav.** "Shared purchases" and "Repairs" are enabled links. "Monthly reports", "Notifications" and the bell stay disabled, with the tooltip `Coming in phase 3`.
- **Figma.** File `EHdHz2iu5xS9CcqL4pG1UL`, English page `16:176`. Phase 2 frames:
  - purchases `16:1490`, purchase-detail `16:1709` (breakdown panel only);
  - repairs `16:1823`, repair-detail `16:1958`, repair-accept `16:2095`, repair-new `16:2232`, repair-done `16:2342`;
  - expense-detail-repair `16:1180`, expense-confirmed-repair `16:3150`, settlement-repair `16:3282`, settlement-pending-repair `16:3384`.

  Use `get_design_context` and `get_screenshot` on each frame before building its page. purchase-plan `16:1592` is **not** built.
- **Removed from Figma (spec §2, §4.5).** Don't build any of these:
  - shopping lists, collecting, budgets, `P-` codes and the Unit price column;
  - issue type, preferred visit time, urgency/priority, due times and the progress-notification toggle;
  - "Technicians can only view assigned tickets.";
  - technician-as-actor timeline lines.
- **Build commands.**
  - Backend: `cd server && JAVA_HOME=$HOME/.jdks/jdk-21.0.13+9/Contents/Home mvn -q verify`. Needs Docker.
  - Frontend: `cd web && npx vitest --run && npm run build && npm run lint`.
- **Never touch** `server/tongshe-server/src/main/resources/application-dev.yml`, or the uncommitted files under `docs/design/dorm-life/`.

## API Contract additions (single source of truth for backend and frontend tasks)

**New ErrorCodes**

| errorCode | HTTP | Default message |
|---|---|---|
| `ITEM_SUM_MISMATCH` | 400 | `Items do not add up to the total` |
| `REPAIR_UPDATED` | 409 | `This ticket was just updated` |

**New enum:** `RepairStatus`: `SUBMITTED` `ACCEPTED` `IN_PROGRESS` `REVIEW` `DONE` `CANCELLED`. "Open" means not `DONE` and not `CANCELLED`.

**Changed payloads**

- **`ExpenseUpsertDTO`** gains two fields:
  - `items?: [{name, quantity?, amount}]`;
  - `repairId?: number`, honoured on create only.
- **`ExpenseUpdateDTO`** gains `items?` and does **not** carry `repairId`.
- **`ExpenseDetailVO`** gains two fields:
  - `items: [{id, name, quantity|null, amount}]`, ordered by id;
  - `repair: {id, code, title, status} | null`.
- **`OverviewVO`** gains `repairTasks: [{repairId, title, status, kind: "REVIEW"|"FOLLOW"}]`.
- **`OverviewVO.ActivityItem`** becomes `{type, actorName, expenseId|null, expenseTitle|null, repairId|null, repairTitle|null, payload, createdAt}`. Repair rows have `type = "REPAIR_UPDATE"` and payload `{fromStatus|null, toStatus|null, note|null}`.

**New endpoints.** All are under `/api/rooms/{roomId}` and guarded by the phase 1 room interceptor. † means the endpoint requires an `Idempotency-Key`.

| Method & path | Body | Returns |
|---|---|---|
| `GET /purchases?page=1&pageSize=10` | – | `PageResult<PurchaseCardVO>` |
| `GET /repairs` | – | `RepairBoardVO` |
| `GET /repairs/closed?page=1&pageSize=10` | – | `PageResult<RepairCardVO>` (DONE + CANCELLED, closedAt desc) |
| `POST /repairs` † | `{title, location, description, photoAttachmentIds: number[]}` | `RepairDetailVO` |
| `GET /repairs/{id}` | – | `RepairDetailVO` |
| `POST /repairs/{id}/status` | `{expectedStatus, toStatus, note?}` | `RepairDetailVO` |
| `POST /repairs/{id}/notes` † | `{note}` | `RepairDetailVO` |
| `PUT /repairs/{id}/assignee` | `{name?, phone?}` | `RepairDetailVO` |
| `POST /repairs/{id}/photos` | `{attachmentId}` | `RepairDetailVO` |

**New shapes**

- `PurchaseCardVO { expenseId, code, title, payerName, occurredOn, totalAmount, itemCount, items: [{name, quantity|null, amount}] (first 3 by id), settledCount, participantCount, paymentState }`
  - `settledCount` = current shares in `SETTLED` or `ADVANCED`.
- `RepairCardVO { id, code, title, location, status, reporterName, assigneeName|null, createdAt, updatedAt, closedAt|null, hasLinkedCost }`
- `RepairBoardVO { open: RepairCardVO[] (updatedAt desc), done: RepairCardVO[] (≤ 20 DONE, closedAt desc), latestNote: {repairId, repairTitle, actorName, note, createdAt} | null }`
- `RepairDetailVO { id, code, title, location, description, status, reporter: PersonVO, assigneeName|null, assigneePhone|null, createdAt, updatedAt, closedAt|null, photos: AttachmentVO[], updates: RepairUpdateVO[] (newest first), linkedExpenses: LinkedExpenseVO[], permissions: RepairPermissionsVO }`
- `RepairUpdateVO { id, actorName, fromStatus|null, toStatus|null, note|null, createdAt }`
- `LinkedExpenseVO { id, code, title, totalAmount, settledCount, participantCount, paymentState }`. It lists ACTIVE expenses only, ordered by id.
- `RepairPermissionsVO { canAdvance, canReview, canWithdraw, hasLinkedCosts, canAddNote, canEditAssignee, canAddPhoto, canRecordCost }`

## Domain Rules (pinned values; tasks reference these by name)

**Items (P)**
- **P1 Items shape.**
  - `items` is optional; `null` and `[]` both mean no items. At most 20 rows → `VALIDATION` `At most 20 items`.
  - `name` is trimmed and 1–40 chars.
  - `quantity` is trimmed; empty means `null`; at most 20 chars.
  - `amount` goes through `Money.parse`, so `INVALID_AMOUNT` applies.
- **P2 Sum.** With ≥ 1 item, Σ item amounts must equal the expense amount exactly (BigDecimal compare). Otherwise → `ITEM_SUM_MISMATCH` with the message `Items add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).` Use "over" when the items exceed the total, as in R2.
- **P3 Edit.** PUT replaces the item rows wholesale: delete, then insert in the new order.
  - Items are **not** an R5 re-confirm field. A total change still triggers R5/R6 through `amount`, as today.
  - If the item rows differ from the old ones (compare normalised name, quantity and amount lists in order), the `UPDATED` payload gains `fromItems` and `toItems`: arrays of `{name, quantity, amount}`.
- **P4 Created payload.** With items, the `CREATED` payload gains `itemCount`.
- **P5 Purchases list.** Lists ACTIVE expenses that have ≥ 1 item, ordered by occurredOn desc, then id desc.

**Repairs (Q)**
- **Q1 Fields.**
  - `title` is trimmed, 1–40.
  - `location` is trimmed, 1–40.
  - `description` is trimmed, 1–500.
  - `note` and reasons are trimmed, 1–200.
  - Assignee `name` and `phone` are trimmed, ≤ 20 each; empty means `null`.
- **Q2 Code.**
  - Format: `R-{yyyyMM of today in room tz}-{NNN}`, where NNN is per room per prefix (max + 1) and formatted with `Locale.ROOT`.
  - It is generated under `roomMapper.lockById(roomId)`. On a duplicate-key race, retry once (the R12 pattern).
- **Q3 Edges.** These are the only legal `(from → to)` pairs:
  - `SUBMITTED→ACCEPTED`, `ACCEPTED→IN_PROGRESS`, `IN_PROGRESS→REVIEW`;
  - `REVIEW→DONE`;
  - `REVIEW→IN_PROGRESS` (reopen);
  - `{SUBMITTED, ACCEPTED, IN_PROGRESS, REVIEW}→CANCELLED` (withdraw).

  Anything else → `INVALID_STATE`.
- **Q4 Who.**
  - "Reviewer" means the ticket's reporter, or any ACTIVE `ADMIN` of the room. `RoomContext.role()` gives the caller's role.
  - `REVIEW→DONE`, reopen and withdraw need a reviewer → otherwise `FORBIDDEN_ACTION`.
  - All other edges, notes, assignee and photos are open to any active member. The room guard already guarantees active membership.
- **Q5 Reasons.** Reopen and withdraw require `note` (1–200) → `VALIDATION`. On other edges, `note` is optional.
- **Q6 Withdraw blocked by costs.** Withdraw while any ACTIVE expense has `repair_id = ticket.id` → `INVALID_STATE` with the message `Void the linked repair costs first.`
- **Q7 Concurrency.**
  - The status change is `UPDATE repair_ticket SET status=?, updated_at=?, closed_at=? WHERE id=? AND room_id=? AND status=#{expectedStatus}`.
  - If `expectedStatus ≠` the current status, or 0 rows are updated → `REPAIR_UPDATED`.
  - Check the edge (Q3) and the permission (Q4) against `expectedStatus` *before* updating. So an illegal edge is always `INVALID_STATE`, and a stale-but-legal one is `REPAIR_UPDATED`.
  - `closed_at` is set when `to` is `DONE` or `CANCELLED`.
  - The `repair_update` row is inserted in the same transaction.
- **Q8 Closed is read-only.** Notes, assignee and photos on a closed ticket → `INVALID_STATE`.
- **Q9 Photos.**
  - At most 6 per ticket. On create, `photoAttachmentIds` has ≤ 6 distinct ids; on add, the count is checked after `SELECT … FOR UPDATE` on the ticket row. Over the limit → `VALIDATION` `A ticket can have at most 6 photos`.
  - Each attachment must be `requireInRoom` and have contentType `image/jpeg` or `image/png`; otherwise → `FILE_TYPE_NOT_ALLOWED` `Photos must be JPG or PNG`.
  - Adding an attachment already on the ticket → `VALIDATION`.
- **Q10 Timeline.**
  - `repair_update` is insert-only: there is no update or delete statement in its mapper.
  - Create inserts `(null → SUBMITTED, note null)`.
  - A note inserts `(null, null, note)`.
  - Assignee changes and photo additions insert nothing.
  - Every write, including the assignee change and photo adds, bumps `repair_ticket.updated_at`.
- **Q11 Permissions flags.** `RepairRules.permissions(ticket, isReviewer, photoCount, hasLinkedCosts)` computes them:
  - `canAdvance` = status ∈ {SUBMITTED, ACCEPTED, IN_PROGRESS};
  - `canReview` = status = REVIEW ∧ isReviewer;
  - `canWithdraw` = open ∧ isReviewer ∧ ¬hasLinkedCosts;
  - `canAddNote` = `canEditAssignee` = open;
  - `canAddPhoto` = open ∧ photoCount < 6;
  - `canRecordCost` = status ≠ CANCELLED.
- **Q12 Cost link.**
  - On expense create with `repairId`, the ticket must be in this room → otherwise `VALIDATION` `This repair can't be linked`. It must not be CANCELLED → otherwise `INVALID_STATE` `This repair was withdrawn`.
  - `repair_id` is never changed by PUT.
- **Q13 Overview repair tasks.**
  - `REVIEW` kind: tickets in REVIEW where the reporter is me, or where the reporter is not an ACTIVE member and I am an ACTIVE `ADMIN`.
  - `FOLLOW` kind: my reported tickets in SUBMITTED/ACCEPTED/IN_PROGRESS.
  - REVIEW items come first, each group ordered by updatedAt desc, at most 4 per group.
- **Q14 Activity merge.** Take the newest 10 `expense_event` rows and the newest 10 `repair_update` rows of the room, merge them by createdAt desc (ties: higher id first within each source), and keep 10.

## Review Focus

1. **Two roommates press "Mark started" at once.** Exactly one transition and one timeline row should result. The other person should get 409 `REPAIR_UPDATED` and the "This ticket was just updated" card. Test: Task 5 `status_concurrentSameTransition_oneWins`.
2. **Fixing a typo in an item after someone paid.** Renaming items (same total) must succeed and leave shares and payments untouched. Changing an item amount (so the total changes) must get `EXPENSE_LOCKED`. Tests: Task 1 `update_itemsRenamedAfterPayment_allowed`, `update_itemsChangeTotalAfterPayment_locked`.
3. **Cents in item sums.** Items `33.33 + 33.33 + 33.34` against `100.00`, and `0.10 + 0.20` against `0.30`, must be accepted on both sides. Tests: Task 1 `create_itemsSumExactCents_accepted`; Task 7 `sumItems` cases in `items.test.ts`, which use cents, never floats.
4. **Reporter moved out while the ticket waits for review.** The admin can accept it and gets the to-do. The former reporter, whose membership is now LEFT, gets 403. Tests: Task 5 `review_reporterLeft_adminAccepts`; Task 6 `overview_reviewTask_goesToAdminWhenReporterLeft`.
5. **Month boundary on codes.** A ticket created at 2026-11-30T16:30Z (Dec 1 in Shanghai) gets `R-202612-001`. Test: Task 3 `create_codeUsesRoomTimezoneMonth`.

---

## File Structure

```
server/tongshe-server/src/main/resources/db/migration/V2__purchases_and_repairs.sql
server/tongshe-pojo/src/main/java/com/tongshe/pojo/
  entity/{ExpenseItem,RepairTicket,RepairPhoto,RepairUpdate}.java   Expense.java (+repairId)
  enums/RepairStatus.java
  dto/{RepairCreateDTO,RepairStatusDTO,RepairNoteDTO,RepairAssigneeDTO,RepairPhotoDTO}.java
      ExpenseUpsertDTO / ExpenseUpdateDTO (+items, +repairId)
  vo/{ItemVO,PurchaseCardVO,RepairCardVO,RepairBoardVO,RepairDetailVO,RepairUpdateVO,
      RepairPermissionsVO,LinkedExpenseVO,RepairRefVO}.java      ExpenseDetailVO, OverviewVO (changed)
server/tongshe-server/src/main/java/com/tongshe/
  controller/{PurchaseController,RepairController}.java
  service/{PurchaseService,RepairService}.java
  service/impl/{PurchaseServiceImpl,RepairServiceImpl,RepairRules,RepairCodeGenerator,ExpenseItems}.java
  mapper/{ExpenseItemMapper,PurchaseMapper,RepairTicketMapper,RepairPhotoMapper,RepairUpdateMapper}.java + XML
server/tongshe-server/src/test/java/com/tongshe/
  expense/{ExpenseItemsTest,RepairCostLinkTest}.java
  ledger/{PurchaseListTest,OverviewRepairsTest}.java
  repair/{RepairRulesTest,RepairCreateTest,RepairBoardTest,RepairStatusTest,RepairNotesPhotosTest}.java
web/src/
  api/types.ts, api/keys.ts (extend), api/hooks/{usePurchases,useRepairs,useRepair,useRepairActions}.ts
  lib/items.ts, lib/repairLabels.ts
  features/expenses/{ItemsEditor,PurchaseBreakdown,LinkedRepair}.tsx (+ form, schema, detail changes)
  features/purchases/{PurchasesPage,PurchaseCard}.tsx
  features/repairs/{RepairBoardPage,RepairCard,RepairNewPage,ClosedRepairsPage,RepairDetailPage,
                    RepairTimeline,RepairActions,RepairPhotos,AssigneeDialog,RepairDonePage}.tsx
web/scripts/walkthrough.mjs, Readme.md
```

---

## Backend

### Task 1: Schema V2 and expense items

**Files:**
- Create: `server/tongshe-server/src/main/resources/db/migration/V2__purchases_and_repairs.sql`
- Create: `entity/ExpenseItem.java`, `vo/ItemVO.java`, `vo/RepairRefVO.java` (`id, code, title, status`), `enums/RepairStatus.java`, `mapper/ExpenseItemMapper.java` + `resources/mapper/ExpenseItemMapper.xml`, `service/impl/ExpenseItems.java`
- Modify: `ErrorCode.java` (add both new codes), `entity/Expense.java` (`Long repairId`), `dto/ExpenseUpsertDTO.java`, `dto/ExpenseUpdateDTO.java`, `vo/ExpenseDetailVO.java`, `service/impl/ExpenseServiceImpl.java`, and the phase 1 tests that construct these records
- Test: `server/tongshe-server/src/test/java/com/tongshe/expense/ExpenseItemsTest.java`

**Interfaces:**
- Produces:
  - `ExpenseUpsertDTO(…, List<Item> items, Long repairId)` with `record Item(String name, String quantity, String amount)`;
  - `ExpenseUpdateDTO(…, List<ExpenseUpsertDTO.Item> items)`, whose `toUpsert()` passes `repairId = null`;
  - `ExpenseDetailVO(…, List<ItemVO> items, RepairRefVO repair)`, where `repair` stays `null` until Task 4;
  - `ItemVO(long id, String name, String quantity, BigDecimal amount)`;
  - `ExpenseItems.validate(List<Item>, BigDecimal total) → List<ExpenseItem>` (P1, P2; pure, static).

- [ ] **Step 1: Write `V2__purchases_and_repairs.sql`.** Use `InnoDB` and `utf8mb4`, and `DATETIME(3)` for every timestamp, as in V1:
  - `expense_item(id PK AI, expense_id BIGINT NOT NULL, name VARCHAR(40) NOT NULL, quantity VARCHAR(20) NULL, amount DECIMAL(10,2) NOT NULL, KEY(expense_id))`.
  - `repair_ticket(id, room_id, code VARCHAR(16), title VARCHAR(40), location VARCHAR(40), description VARCHAR(500), status VARCHAR(12), reporter_id, assignee_name VARCHAR(20) NULL, assignee_phone VARCHAR(20) NULL, created_at, updated_at, closed_at NULL, UNIQUE(room_id, code), KEY(room_id, status))`.
  - `repair_photo(id, repair_id, attachment_id, created_at, UNIQUE(repair_id, attachment_id))`.
  - `repair_update(id, room_id, repair_id, actor_id, from_status VARCHAR(12) NULL, to_status VARCHAR(12) NULL, note VARCHAR(200) NULL, created_at, KEY(repair_id), KEY(room_id, created_at))`.
  - `ALTER TABLE expense ADD COLUMN repair_id BIGINT NULL, ADD KEY idx_expense_repair (repair_id)`.
  - `CREATE INDEX` on `payment(expense_id)`, `payment(share_id)` and `expense_event(expense_id)`.
- [ ] **Step 2: Write the failing tests** in `ExpenseItemsTest` (an IntegrationTest that drives the HTTP API like `ExpenseCreateTest`):
  - `create_withItems_returnsItemsInOrder`: items Dish soap/`2 bottles`/`36.00`, Toilet paper/`2 rolls`/`48.00` and Trash bags/–/`20.00` against amount `104.00`. Detail `items` should have 3 rows in that order, with `quantity` null on the third.
  - `create_itemsSumExactCents_accepted`: `33.33`, `33.33`, `33.34` vs `100.00` and `0.10`, `0.20` vs `0.30` are both 200.
  - `create_itemsSumMismatch_rejected`: `50.00`, `49.99` vs `100.00` → 400 `ITEM_SUM_MISMATCH`, msg `Items add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short).`
  - `create_21Items_rejected` → 400 `VALIDATION`. `create_itemNameBlank_rejected` → 400. `create_itemAmountZero_rejected` → 400 `INVALID_AMOUNT`.
  - `create_withItems_createdPayloadHasItemCount`: the `CREATED` event payload has `itemCount == 3`.
  - `update_itemsRenamedAfterPayment_allowed`: an expense with items, where one share is paid (`PENDING_VERIFY`). A PUT that renames an item with the same total → 200, `reconfirm == false`, and share/payment statuses are unchanged. The `UPDATED` payload has `fromItems` and `toItems`.
  - `update_itemsChangeTotalAfterPayment_locked`: the same setup, with item amounts changed and the total changed to match → 409 `EXPENSE_LOCKED`.
  - `update_removeAllItems_keepsExpense`: a PUT with `items: []` → detail `items` is empty, and the total is unchanged.
  - `update_sameItems_noItemsInPayload`: a PUT that changes only the title → no `fromItems` key.
- [ ] **Step 3: Run** `mvn -q -pl tongshe-server -am verify -Dtest=ExpenseItemsTest -Dsurefire.failIfNoSpecifiedTests=false` from `server/`. Expected: FAIL (`items` unknown / 400).
- [ ] **Step 4: Implement.**
  - `ExpenseItems.validate` covers P1 and P2. The message format is the same as R2's (reuse the helper that builds the R2 message if it is reachable, otherwise mirror its format).
  - `ExpenseServiceImpl.create`/`update` call it after `validate(dto)`, insert the items after the expense row (P3: delete then insert on update), and add the payload keys (P3, P4).
  - `detail` loads the items.
  - `ExpenseItemMapper` has `insert`, `deleteByExpense` and `findByExpense` (ORDER BY id).
- [ ] **Step 5: Run** `ExpenseItemsTest` again, then the full `mvn -q verify`. Expected: PASS, with every phase 1 test still green (V2 applies on a clean DB).
- [ ] **Step 6: Commit** `feat(server): expense items and V2 schema`.

### Task 2: Purchases list

**Files:**
- Create: `controller/PurchaseController.java`, `service/PurchaseService.java`, `service/impl/PurchaseServiceImpl.java`, `mapper/PurchaseMapper.java` + XML, `vo/PurchaseCardVO.java`
- Test: `ledger/PurchaseListTest.java`

**Interfaces:**
- Consumes: `LedgerMapper.findCurrentShares(List<Long>)`, `ExpenseStates.paymentState(shares, payerId)`, and `ExpenseItemMapper` (Task 1).
- Produces: `GET /purchases` → `PageResult<PurchaseCardVO>`. It is paged with PageHelper (`page` ≥ 1, `pageSize` 1–50, default 10), like the ledger list.

- [ ] **Step 1: Failing tests.**
  - `list_onlyActiveExpensesWithItems`: one expense with items, one without, and one with items that was voided → only the first is listed.
  - `list_cardShowsFirstThreeItemsAndCount`: 4 items → `items.length == 3` (the first three by id), `itemCount == 4`.
  - `list_settledCount`: 4 participants, payer ADVANCED, one SETTLED via a verified payment → `settledCount == 2`, `paymentState == "PARTIAL"`.
  - `list_otherRoom_forbidden` → 403 `FORBIDDEN_ROOM`.
  - `list_orderedByOccurredOnDesc`.
- [ ] **Step 2: Run** `-Dtest=PurchaseListTest`. Expected: FAIL (404).
- [ ] **Step 3: Implement.**
  - The page query selects expenses `WHERE room_id=? AND status='ACTIVE' AND EXISTS(SELECT 1 FROM expense_item i WHERE i.expense_id=e.id)`, joined to the payer name, ordered by `occurred_on DESC, id DESC`.
  - Then batch-load the items and the current shares for the page's ids (one query each, as in `LedgerServiceImpl.toItems`).
- [ ] **Step 4: Run** `PurchaseListTest`, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): purchases list`.

### Task 3: Repair tickets: rules, create, detail, board

**Files:**
- Create:
  - entities `RepairTicket`, `RepairPhoto`, `RepairUpdate`
  - mappers `RepairTicketMapper`, `RepairPhotoMapper`, `RepairUpdateMapper` + XML
  - `service/impl/RepairRules.java`, `service/impl/RepairCodeGenerator.java`, `service/RepairService.java`, `service/impl/RepairServiceImpl.java`
  - `controller/RepairController.java`
  - `dto/RepairCreateDTO.java`
  - VOs `RepairCardVO`, `RepairBoardVO`, `RepairDetailVO`, `RepairUpdateVO`, `RepairPermissionsVO`, `LinkedExpenseVO`
- Test: `repair/RepairRulesTest.java` (pure unit), `repair/RepairCreateTest.java`, `repair/RepairBoardTest.java`

**Interfaces:**
- Produces:
  - `RepairRules`, a pure class with no Spring:
    - `static boolean isEdge(RepairStatus from, RepairStatus to)` (Q3);
    - `static boolean needsReviewer(RepairStatus from, RepairStatus to)` (Q4);
    - `static boolean needsReason(RepairStatus from, RepairStatus to)` (Q5);
    - `static boolean isOpen(RepairStatus s)`;
    - `static RepairPermissionsVO permissions(RepairTicket t, boolean isReviewer, int photoCount, boolean hasLinkedCosts)` (Q11).
  - `RepairServiceImpl`:
    - `boolean isReviewer(RepairTicket t)` (Q4; reporter id == me, or `RoomContext.role() == ADMIN`);
    - `RepairDetailVO detail(long id)`, `RepairBoardVO board()`, `PageResult<RepairCardVO> closed(int page, int pageSize)`, `RepairDetailVO create(RepairCreateDTO)`.
  - `RepairTicketMapper.findInRoom(id, roomId)`, `RepairTicketMapper.lockInRoom(id, roomId)` and `RepairTicketMapper.transition(id, roomId, expected, to, updatedAt, closedAt) → int`, used by Task 5.
  - `RepairUpdateMapper.insert`, `findByRepair`.
  - `RepairPhotoMapper.insert`, `countByRepair`, `findAttachmentsByRepair`.

- [ ] **Step 1: Failing unit tests in `RepairRulesTest`.**
  - `isEdge`: exhaustive over all 6×6 pairs. The 9 legal pairs listed in Q3 are true; every other pair is false.
  - `needsReviewer`: true exactly for REVIEW→DONE, REVIEW→IN_PROGRESS and *→CANCELLED.
  - `needsReason`: true exactly for REVIEW→IN_PROGRESS and *→CANCELLED.
  - `permissions` table:
    - SUBMITTED/non-reviewer → `canAdvance` true, `canReview` false, `canWithdraw` false.
    - REVIEW/reviewer → `canReview` true, `canAdvance` false.
    - IN_PROGRESS/reviewer with `hasLinkedCosts` → `canWithdraw` false, `hasLinkedCosts` true.
    - DONE → only `canRecordCost` true.
    - CANCELLED → everything false.
    - `photoCount == 6` → `canAddPhoto` false.
- [ ] **Step 2: Failing integration tests.**

  `RepairCreateTest`:
  - `create_returnsSubmittedTicketWithCodeAndTimeline`: the code is `R-202612-001` (the default clock is 2026-12-10), status SUBMITTED, one update with `fromStatus` null, `toStatus` SUBMITTED and the reporter as actor.
  - `create_secondTicketSameMonth_increments` → `R-202612-002`.
  - `create_codeUsesRoomTimezoneMonth`: the clock is set to `2026-11-30T16:30:00Z` → `R-202612-001`.
  - `create_sameIdempotencyKeyTwice_oneTicket`.
  - `create_missingIdempotencyKey_400`.
  - `create_withTwoPngPhotos_detailListsThem`.
  - `create_sevenPhotos_rejected` → `VALIDATION`.
  - `create_pdfPhoto_rejected` → `FILE_TYPE_NOT_ALLOWED`.
  - `create_photoFromOtherRoom_rejected` → 404.
  - `create_titleTooLong_rejected` and `create_descriptionBlank_rejected` → 400.
  - `detail_otherRoom_forbidden` → 403. `detail_unknownId_404`.

  `RepairBoardTest`:
  - `board_groupsOpenAndDone`: tickets in SUBMITTED and REVIEW go to `open`, and one in DONE goes to `done`. Set statuses with direct SQL in the test.
  - `board_doneCappedAt20`.
  - `board_cancelledOnlyInClosedList`.
  - `board_latestNoteIsNewestNoteInRoom`.
  - `closed_pagedByClosedAtDesc`.
  - `detail_permissionsReflectReviewer`: the reporter on a REVIEW ticket → `canReview` true; another member → false; the admin → true.
- [ ] **Step 3: Run** `-Dtest='Repair*Test'`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - `RepairRules` (the enum exists from Task 1).
  - The mappers: `repair_update` has no update or delete statements (Q10).
  - `RepairCodeGenerator.next(roomId, LocalDate today)` (Q2; prefix `R-`).
  - `create` validates Q1 and Q9, then takes `roomMapper.lockById`, then inserts the ticket, photos and update. It is wrapped by `IdempotencyService.run(…, IdemRequest.of("repair.create", dto, roomId), RepairDetailVO.class, …)` in the controller, as `ExpenseController.create` is.
  - `detail` loads the photos as `AttachmentVO`s (no URLs; the web asks the existing `GET /attachments/{id}` per photo) and `linkedExpenses` (ACTIVE expenses with `repair_id = id`, with share counts as in Task 2), and computes the permissions through `RepairRules`.
- [ ] **Step 5: Run** the repair tests, then the full suite. Expected: PASS.
- [ ] **Step 6: Commit** `feat(server): repair tickets with photos, board and detail`.

### Task 4: Link repair costs to expenses

**Files:**
- Modify: `ExpenseServiceImpl.java` (create validation Q12, `repair` on detail), `ExpenseMapper.xml` (insert `repair_id`)
- Test: `expense/RepairCostLinkTest.java`

**Interfaces:**
- Consumes: `RepairTicketMapper.findInRoom(id, roomId)` (Task 3).
- Produces: `ExpenseDetailVO.repair`. `RepairDetailVO.linkedExpenses` and `permissions.hasLinkedCosts` now see real data.

- [ ] **Step 1: Failing tests.**
  - `create_withRepairId_detailShowsRepairRef`.
  - `create_repairFromOtherRoom_rejected` → 400 `VALIDATION` `This repair can't be linked`.
  - `create_repairCancelled_rejected` → 409 `INVALID_STATE` `This repair was withdrawn`.
  - `create_repairDone_allowed`.
  - `update_cannotChangeRepairId`: a PUT body cannot carry it, and after a PUT the ref is unchanged.
  - `create_sameKeyTwice_oneLinkedExpense`.
  - `repairDetail_listsActiveLinkedExpensesOnly`: void one of two → only one is listed, and `hasLinkedCosts` stays true.
  - `repairDetail_allLinkedVoided_hasLinkedCostsFalse`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Q12 runs in `create` before the room lock. The detail's `repair` is a single lookup by `expense.repairId`.
- [ ] **Step 4: Run** the new test, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): link repair costs to tickets`.

### Task 5: Repair actions: status, notes, assignee, photos

**Files:**
- Create: `dto/{RepairStatusDTO,RepairNoteDTO,RepairAssigneeDTO,RepairPhotoDTO}.java`
- Modify: `RepairController.java`, `RepairService.java`, `RepairServiceImpl.java`, `RepairTicketMapper` + XML
- Test: `repair/RepairStatusTest.java`, `repair/RepairNotesPhotosTest.java`

**Interfaces:**
- Consumes: `RepairRules`, `RepairTicketMapper.transition/lockInRoom` (Task 3), and the `expense.repair_id` lookup (Task 4).
- Produces:
  - `RepairDetailVO changeStatus(long id, RepairStatusDTO)`;
  - `addNote(long id, String note)`, which the controller wraps in idempotency `"repair.note"`;
  - `setAssignee(long id, RepairAssigneeDTO)`;
  - `addPhoto(long id, long attachmentId)`.

- [ ] **Step 1: Failing tests.**

  `RepairStatusTest`:
  - `advance_fullPath_byNonReporter`: a member who is not the reporter moves SUBMITTED→ACCEPTED→IN_PROGRESS→REVIEW → 3 new updates with the right from/to.
  - `skipStep_rejected`: SUBMITTED→IN_PROGRESS → 409 `INVALID_STATE`.
  - `staleExpected_returnsRepairUpdated`: expected SUBMITTED while the actual is ACCEPTED → 409 `REPAIR_UPDATED`.
  - `status_concurrentSameTransition_oneWins`: two threads post the same ACCEPTED→IN_PROGRESS with a `CountDownLatch` start → statuses {200, 409 `REPAIR_UPDATED`}, and exactly one new update row.
  - `accept_byOtherMember_forbidden` → 403 `FORBIDDEN_ACTION`.
  - `accept_byReporter_setsClosedAt`.
  - `accept_byAdmin_allowed`.
  - `review_reporterLeft_adminAccepts`: the reporter's membership is set to LEFT; the admin's accept → 200; the former reporter's call → 403 `FORBIDDEN_ROOM`.
  - `reopen_requiresReason`: an empty note → 400; with a reason → status IN_PROGRESS and the update note is stored.
  - `withdraw_byReporterWithReason_closes`.
  - `withdraw_withActiveLinkedCost_rejected` → 409 `INVALID_STATE` `Void the linked repair costs first.`
  - `withdraw_afterCostVoided_allowed`.
  - `withdraw_doneTicket_rejected` → `INVALID_STATE`.

  `RepairNotesPhotosTest`:
  - `note_appendsUpdateWithNullStatuses`.
  - `note_sameKeyTwice_oneRow`.
  - `note_onClosedTicket_rejected`.
  - `assignee_setAndClear_noTimelineRow`.
  - `assignee_tooLong_rejected`.
  - `photo_add_thenSeventhRejected`.
  - `photo_duplicate_rejected`.
  - `photo_pdf_rejected`.
  - `photo_onDoneTicket_rejected`.
  - `updatedAtBumpsOnEveryWrite`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** Q3–Q10 exactly, in this order inside `changeStatus`:
  1. Load the ticket (404 if not in the room).
  2. Validate the edge against `expectedStatus` (Q3).
  3. Check reviewer rights (Q4).
  4. Check the reason (Q5).
  5. For CANCELLED, check linked costs (Q6).
  6. Run the conditional update; on 0 rows → `REPAIR_UPDATED` (Q7).
  7. Insert the update row.
  8. Return the detail.

  Photo adds lock the ticket row first (Q9).
- [ ] **Step 4: Run** both tests, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): repair status changes, notes, assignee and photos`.

### Task 6: Overview: repair tasks and merged activity

**Files:**
- Modify: `vo/OverviewVO.java` (`repairTasks`, the new `ActivityItem` shape), `LedgerServiceImpl.overview`, `LedgerMapper.java` + XML (or a repair mapper query), and existing overview tests that read `activity[*].expenseId`
- Test: `ledger/OverviewRepairsTest.java`

**Interfaces:**
- Produces: `OverviewVO.RepairTask(long repairId, String title, RepairStatus status, String kind)` and `ActivityItem(String type, String actorName, Long expenseId, String expenseTitle, Long repairId, String repairTitle, Map<String,Object> payload, Instant createdAt)`.

- [ ] **Step 1: Failing tests.**
  - `overview_reviewTaskForReporter`.
  - `overview_reviewTask_goesToAdminWhenReporterLeft`.
  - `overview_noReviewTaskForOtherMembers`.
  - `overview_followTasksForMyOpenTickets`: a SUBMITTED and an IN_PROGRESS ticket that I reported are listed; DONE and CANCELLED are not.
  - `overview_reviewBeforeFollow`.
  - `overview_activityMergesRepairUpdatesByTime`: interleaved expense events and repair updates come back in createdAt desc order; a repair row has `type == "REPAIR_UPDATE"`, `expenseId` null and `repairTitle` set.
  - `overview_activityCappedAt10`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** Q13 and Q14.
- [ ] **Step 4: Run** the new test and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): repairs on the overview`.

---

## Web

Every web task follows the phase 1 pattern:
- hooks in `src/api/hooks`, query keys in `src/api/keys.ts`, types in `src/api/types.ts`;
- MSW handlers in tests;
- state cards from `StateCard`;
- `useIdempotencyKey` (or the phase 1 equivalent) for † endpoints.

Copy that is not in Figma is written in the same short, plain tone.

### Task 7: Items in the expense form and detail

**Files:**
- Create: `web/src/lib/items.ts` (+ `items.test.ts`), `features/expenses/ItemsEditor.tsx`, `features/expenses/PurchaseBreakdown.tsx`
- Modify: `api/types.ts`, `features/expenses/expenseSchema.ts` (+ test), `ExpenseForm.tsx`, `ExpenseFormPage.tsx` (`?purchase=1`; copy carries items), `ExpenseDetailPage.tsx`
- Test: `ExpenseFormPage.test.tsx`, `ExpenseDetailPage.test.tsx`, `items.test.ts`, `expenseSchema.test.ts`

**Interfaces:**
- Produces:
  - `sumItems(items: {amount: string}[]): string | null`. It sums in integer cents and returns the 2-dp string, or `null` if any amount is invalid.
  - `ItemsEditor` props: `{ items, onChange, disabled }`.
  - `PurchaseBreakdown` props: `{ items: ItemVO[], total: string }`.

- [ ] **Step 1: Failing tests.**
  - `items.test.ts`: `sumItems` of `33.33`, `33.33`, `33.34` → `"100.00"`; `0.10`, `0.20` → `"0.30"`; an invalid entry → `null`.
  - Schema: item name required ≤ 40, quantity ≤ 20, amount uses the phase 1 money rule, max 20 rows.
  - Form:
    - `adding an item makes the total read-only and equal to the sum`;
    - `removing the last item restores manual total`;
    - `submits items in the request body`;
    - `?purchase=1 opens the items section with Supplies selected`;
    - `copyFrom carries items`;
    - `shows ITEM_SUM_MISMATCH message from the server`.
  - Detail:
    - `renders Purchase breakdown with Item / Qty / Paid and Total paid when items exist`;
    - `no breakdown without items`.
- [ ] **Step 2: Run** `npx vitest --run src/lib/items.test.ts src/features/expenses`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The editor sits above the split preview, under the heading `Items (optional)`, with an `Add an item` button (Figma copy).
  - While items exist, the amount field shows `sumItems` and is read-only, and the split preview uses that total.
  - The breakdown panel follows Figma `16:1709`, without the Unit price column.
- [ ] **Step 4: Run** the same command, then the full `npx vitest --run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): purchase items on expenses`.

### Task 8: Shared purchases page and nav

**Files:**
- Create: `features/purchases/PurchasesPage.tsx`, `features/purchases/PurchaseCard.tsx`, `api/hooks/usePurchases.ts`
- Modify: `App.tsx` (route `purchases`), `components/layout/Sidebar.tsx` (enable "Shared purchases" → `purchases`; Notifications hint `Coming in phase 3`), `Sidebar.test.tsx`
- Test: `features/purchases/PurchasesPage.test.tsx`

- [ ] **Step 1: Failing tests.**
  - `lists purchase cards with first three items, item count, total and settle line`: shows `2/4 settled`, or `All settled` when `paymentState` is SETTLED.
  - `card links to the expense detail`.
  - `Record a purchase goes to /expenses/new?purchase=1`.
  - `empty state shows No purchases yet with the button`.
  - `pagination`.
  - Sidebar: `Shared purchases is a link`, `Notifications tooltip says Coming in phase 3`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** from Figma `16:1490`, keeping only the completed-card style. Each card shows: title; `{payerName} · {Dec 6}`; up to 3 item lines with amounts; `{n} items purchased · Total paid` with the total; `{code} · {settle line}`; and `View purchase & receipt`.
- [ ] **Step 4: Run** the tests, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): shared purchases page`.

### Task 9: Repair board and report form

**Files:**
- Create:
  - `lib/repairLabels.ts`
  - `api/hooks/useRepairs.ts`
  - `features/repairs/RepairBoardPage.tsx`, `RepairCard.tsx`, `RepairNewPage.tsx`
  - `features/repairs/ClosedRepairsPage.tsx` (route `repairs/closed`)
- Modify: `App.tsx` (routes `repairs`, `repairs/new`, `repairs/closed`), `Sidebar.tsx` (enable "Repairs" → `repairs`), `api/hooks/useUpload.ts` (add `checkPhoto`: JPG/PNG ≤ 10 MB)
- Test: `features/repairs/RepairBoardPage.test.tsx`, `features/repairs/RepairNewPage.test.tsx`

**Interfaces:**
- Produces `repairLabels.ts`:
  - `STATUS_LABEL: Record<RepairStatus, string>` = `Submitted`, `Accepted`, `In progress`, `Review due`, `Done`, `Withdrawn`;
  - `BOARD_COLUMNS` = `Submitted` [SUBMITTED], `In progress` [ACCEPTED, IN_PROGRESS], `Review due` [REVIEW], `Done` [DONE];
  - `updateLine(u: RepairUpdateVO): {title, detail}`:
    - null→SUBMITTED: `{actor} · Issue reported`;
    - →ACCEPTED: `Accepted · recorded by {actor}`;
    - ACCEPTED→IN_PROGRESS: `Repair started · recorded by {actor}`;
    - IN_PROGRESS→REVIEW: `Work completed · recorded by {actor}`;
    - REVIEW→DONE: `{actor} · Repair accepted`;
    - REVIEW→IN_PROGRESS: `{actor} · Reopened`;
    - →CANCELLED: `{actor} · Withdrawn`;
    - note only: `{actor} · Progress update`;
    - `detail` = the note.

  Confirm the stepper wording against Figma `16:1958`, and use Figma's wording where it differs.

- [ ] **Step 1: Failing tests.**
  - Board:
    - `four columns with counts`;
    - `ACCEPTED and IN_PROGRESS share the In progress column with status chips`;
    - `Done shows server's done list`;
    - `latest note card hidden when null`;
    - `View closed tickets link`;
    - `empty state No repairs yet`.
  - New form:
    - `requires title, location, description with length limits`;
    - `rejects a PDF photo and a 7th photo client-side`;
    - `submits with an Idempotency-Key and photo ids then navigates to detail`;
    - `upload failure keeps typed fields`;
    - `does not render issue type, visit time, urgency or notification toggle`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** from Figma `16:1823` and `16:2232`. Photos are uploaded one by one through the existing attachment upload, and thumbnails come from the existing attachment link hook.
- [ ] **Step 4: Run** the tests and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): repair board and report form`.

### Task 10: Repair detail, actions and done page

**Files:**
- Create: `api/hooks/useRepair.ts`, `api/hooks/useRepairActions.ts`, `features/repairs/RepairDetailPage.tsx`, `RepairTimeline.tsx`, `RepairActions.tsx`, `RepairPhotos.tsx`, `AssigneeDialog.tsx`, `RepairDonePage.tsx`
- Modify: `App.tsx` (routes `repairs/:id`, `repairs/:id/done`), `components/states/StateCard.tsx` (preset `repairUpdated`: title `This ticket was just updated`, button `View latest`)
- Test: `features/repairs/RepairDetailPage.test.tsx`

- [ ] **Step 1: Failing tests.**
  - `timeline renders updateLine for each update, newest first`.
  - `stepper highlights current status`.
  - `SUBMITTED shows Mark accepted; ACCEPTED shows Mark started; IN_PROGRESS shows Mark work done`. Each posts `{expectedStatus, toStatus}`.
  - `REVIEW + canReview shows Accept repair and Still an issue · Reopen`. Reopen opens a reason dialog, and its submit is disabled until a reason is entered.
  - `REVIEW without canReview shows Waiting for {reporter} to review`.
  - `Accept repair navigates to /repairs/:id/done`.
  - `409 REPAIR_UPDATED shows the repairUpdated card; View latest refetches`.
  - `Withdraw hidden when canWithdraw false; when hasLinkedCosts shows Void the linked repair costs first.`
  - `note composer posts with an Idempotency-Key and clears`.
  - `assignee dialog saves name and phone`.
  - `Add photo hidden at 6 photos`.
  - `Linked expenses lists code, total and settle line; None + Record and confirm repair costs separately. when empty`.
  - `Record repair cost links to /expenses/new?repairId={id}`.
  - `closed ticket shows no composer or actions`.
  - `no Priority row`.
  - Done page: `Repair complete heading, ticket code line, Back to repair board`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** from Figma `16:1958`, `16:2095` and `16:2342`. The status banner reads:
  - IN_PROGRESS: `{assignee} is working on it` when an assignee is set, otherwise `Repair in progress`;
  - REVIEW: `Repair done. Ready for review.` / `The ticket closes once you confirm it works.` (Figma).

  Write the copy for the other statuses in the same tone.
- [ ] **Step 4: Run** the tests and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): repair detail and review`.

### Task 11: Repair costs in the expense form and detail

**Files:**
- Create: `features/expenses/LinkedRepair.tsx`
- Modify: `ExpenseFormPage.tsx` / `ExpenseForm.tsx` (`?repairId=`, copy rules), `ExpenseDetailPage.tsx`, `api/types.ts`
- Test: `ExpenseFormPage.test.tsx`, `ExpenseDetailPage.test.tsx`

- [ ] **Step 1: Failing tests.**
  - `?repairId prefills title from the ticket, category Repairs, shows Linked repair R-… · title, sends repairId`.
  - `copyFrom a repair cost keeps repairId`.
  - `copyFrom a repair cost whose ticket is CANCELLED drops the link and shows The linked repair was withdrawn, so this copy won't be linked.`
  - `edit form shows the linked repair read-only and never sends repairId`.
  - `detail shows Linked repair R-… · title linking to the ticket`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The form fetches the ticket through `useRepair` for the banner and the prefill. On the detail page, add the `Linked repair` row in the details block.
- [ ] **Step 4: Run** the tests and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): link repair costs`.

### Task 12: Overview: repair tasks and activity

**Files:**
- Modify: `features/overview/TodayTasks.tsx`, `features/overview/ActivityFeed.tsx`, `lib/eventText.ts`, `api/types.ts`
- Test: `features/overview/OverviewPage.test.tsx`, plus `lib/eventText` tests if present

- [ ] **Step 1: Failing tests.**
  - Tasks:
    - the order is confirm, then verify, then repair REVIEW, then repair FOLLOW, still capped at 4;
    - a REVIEW task reads `{title} ready for review` / `Check that it works before accepting.` and links to the ticket;
    - a FOLLOW task reads `{title} · {STATUS_LABEL}` / `View latest progress`.
  - Activity:
    - `REPAIR_UPDATE renders Repair progress updated with the note`, or `{repairTitle} · {STATUS_LABEL[toStatus]}` when there is no note; it links to the ticket;
    - `CREATED with itemCount renders {actor} recorded a purchase / {title} · {n} items`;
    - `CREATED says Please confirm your share. only when that expense is in overview.toConfirm`. This is the phase 1 follow-up; elsewhere it reads `Total ¥ X.`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Pass `toConfirm` ids into the activity renderer. On the expense detail timeline, keep "Please confirm your share." only while `allConfirmed` is false.
- [ ] **Step 4: Run** the tests and the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): repairs and purchases on the overview`.

### Task 13: Phase 1 follow-ups

**Files:**
- Modify:
  - `components/states/StateCard.tsx` (`expenseUpdated` lines → `This expense has changed since you opened it.` / `Review the latest version.`)
  - `features/attachments/ReceiptLink.tsx` (optional `label` prop for the aria-label) and `ShareTable.tsx` (aria-label `View {name}'s payment receipt`)
  - `features/auth/registerSchema.ts` (`Use at most 72 bytes; try a shorter password`)
  - `InviteServiceImpl.java` (`password must be at most 72 bytes.`)
  - `components/layout/Sidebar.tsx` (highlight `Expenses` on `attachments/*`)
  - `Readme.md` (bootstrap limits: account 3–32 letters or digits; password 8–64 characters and at most 72 UTF-8 bytes)
- Test: the existing tests of those components and of `InviteFlowTest`, updated for the new strings; Sidebar `highlights Expenses on a receipt page`; ShareTable `receipt link names the member`.

- [ ] **Step 1: Update the tests to the new strings and behaviours.** Run them. Expected: FAIL.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Run** the web suite and `mvn -q verify`. Expected: PASS.
- [ ] **Step 4: Commit** `fix: phase 1 follow-ups (copy, a11y, sidebar, readme)`.

### Task 14: Walkthrough and end-to-end verification

**Files:**
- Modify: `web/scripts/walkthrough.mjs`, `Readme.md` (phase 2 features line, walkthrough coverage), `CLAUDE.md` only if a command changed

- [ ] **Step 1: Fix the cross-check (phase 1 follow-up).** Fetch `GET /api/rooms/{id}/expenses/summary` with Lin's token, then assert:
  - overview `To pay` == `summary.myToPay`;
  - ledger `My outstanding balance` == `summary.outstandingToPay`.

  This replaces the direct overview-vs-ledger comparison.
- [ ] **Step 2: Add a `purchase` step.**
  1. Zhou records `Cleaning supplies` with 3 items summing to `104.00`.
  2. `/purchases` shows the card with `3 items purchased`.
  3. The detail shows `Purchase breakdown` and `Total paid ¥ 104.00`.
- [ ] **Step 3: Add a `repair` step.**
  1. Lin reports `Leaking balcony tap` with one PNG photo.
  2. Zhou marks it accepted, started and work done.
  3. Zhou sees no `Accept repair` button.
  4. Lin reopens it with a reason.
  5. Zhou marks the work done again.
  6. Lin accepts it and sees `Repair complete`.
  7. Zhou records the repair cost `80.00` from the ticket.
  8. The expense detail shows `Linked repair R-`.
  9. The ticket shows the linked expense.
  10. Lin can no longer withdraw the ticket (it is DONE).
- [ ] **Step 4: Run.** Use an empty database (see Readme): `cd web && npm run walkthrough`. Expected: every step passes. Save the screenshots of the new pages and compare them with Figma frames `16:1490`, `16:1823`, `16:1958`, `16:2095`, `16:2232` and `16:2342`; fix any obvious layout drift.
- [ ] **Step 5: Run the full suites.** `cd server && mvn -q verify` and `cd web && npx vitest --run && npm run build && npm run lint`. Expected: all green; lint shows only the 3 pre-existing warnings.
- [ ] **Step 6: Commit** `test(web): walkthrough covers purchases and repairs; docs`.

# Tongshe Phase 3 · Part 1 (Member Management) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let members leave and admins remove members, hand over the admin role and reset passwords, all without ever letting money go unsettled. Members can change their own password, and a reset forces a new password at the next sign-in.

**Architecture:**
- **Sessions.** A `token_version` on `user` goes into the JWT as `tv`. `AuthInterceptor` already loads the user on every request, so it now also compares `tv`, and it gates users who must change their password.
- **Members.** A new `MemberService` owns leave, remove, make-admin, reset-password and the "blockers" query. Every check and write happens under the room row lock.
- **Locking.** Expense create and update are tightened so that nobody can be put into an expense after they leave. Lock order stays room first, then anything else.
- **Web.** The web gets a forced "Set a new password" page, an Account page, and the actions on the Members page.

**Tech Stack:** Unchanged (Spring Boot 4.2 / Java 21 / MyBatis / Flyway / MySQL 8.4 / Testcontainers; React 19 / Vite / TS / Tailwind 4 / Radix / TanStack Query / zod / Vitest + MSW / Playwright walkthrough). No new dependencies. The "⋯" menu uses the existing Radix Popover.

**Spec:** `docs/superpowers/specs/2026-12-14-tongshe-phase3-design.md` §4.1 (plus §4.6–§4.8 rows for part 1). Earlier specs and plans (`2026-12-11-tongshe-phase1*`, `2026-12-13-tongshe-phase2*`) still hold, including rules R1–R17, P1–P5 and Q1–Q14.

## Global Constraints

- **Earlier plans still binding.** Every Global Constraint of the phase 1 and phase 2 plans still applies:
  - English-only copy;
  - money as 2-decimal strings;
  - UTC `Instant`s and the room timezone from the `Clock`;
  - the `Result`/`PageResult` envelope (the error text is in `msg`);
  - the `/api` prefix;
  - visual tokens.
- **No Redis.** Part 1 does not use Redis.
- **Nav unchanged.** "Monthly reports", "Notifications" and the bell stay disabled with the tooltip `Coming in phase 3`.
- **Lock order** is room first (`roomMapper.lockById`), then ticket or expense rows. This holds everywhere. Never lock a room after an expense or ticket row.
- **Figma.** File `EHdHz2iu5xS9CcqL4pG1UL`, frame members `16:2954`. The Account page, the forced-change page and the dialogs have no frame. Build them from the existing primitives (`Panel`, `Field`, `Input`, `Button`, `Dialog`), in the login page's and members page's style.
- **Build commands.**
  - Backend: `cd server && JAVA_HOME=$HOME/.jdks/jdk-21.0.13+9/Contents/Home mvn -q verify` (needs Docker).
  - Frontend: `cd web && npx vitest --run && npm run build && npm run lint`.
- **Never touch** `server/tongshe-server/src/main/resources/application-dev.yml`, or the uncommitted files under `docs/design/dorm-life/`.

## API Contract additions (single source of truth for backend and frontend tasks)

**New ErrorCodes**

| errorCode | HTTP | Default message |
|---|---|---|
| `PASSWORD_CHANGE_REQUIRED` | 403 | `Set a new password to continue` |
| `MEMBER_NOT_SETTLED` | 409 | `Settle the open expenses first` |

**Changed payloads**

- `UserVO` (inside `AuthResult` from login and join) and `MeVO` gain `mustChangePassword: boolean`.

**New endpoints.** All `/api/rooms/{roomId}/…` paths go through the existing room interceptor, so the caller is always an ACTIVE member.

| Method & path | Who | Body | Returns |
|---|---|---|---|
| `GET /api/rooms/{roomId}/members/{userId}/blockers` | the member themself, or the ADMIN | – | `BlockerVO[]` (empty = settled) |
| `POST /api/rooms/{roomId}/leave` | a MEMBER (not the ADMIN) | – | `null` |
| `POST /api/rooms/{roomId}/members/{userId}/remove` | ADMIN | – | `RoomVO` |
| `POST /api/rooms/{roomId}/members/{userId}/make-admin` | ADMIN | – | `RoomVO` |
| `POST /api/rooms/{roomId}/members/{userId}/reset-password` | ADMIN | – | `{temporaryPassword}` |
| `PUT /api/me/password` | any signed-in user | `{currentPassword?, newPassword}` | `AuthResult` (fresh token) |

**New shape**

- `BlockerVO { expenseId, code, title, occurredOn, reason, amount }`.
- `reason` is one of:
  - `UNPAID`: their own share is `UNPAID`;
  - `PAYMENT_PENDING`: their own share is `PENDING_VERIFY`;
  - `OWED`: they are the payer, and others' shares are `UNPAID`;
  - `TO_VERIFY`: they are the payer, and others' shares are `PENDING_VERIFY`;
  - `RECORDED`: they created an expense that isn't fully settled, and none of the other reasons apply to it.
- There is one row per (expense, reason).
- `amount`:
  - for `UNPAID` and `PAYMENT_PENDING`: their share;
  - for `OWED` and `TO_VERIFY`: the sum of the matching shares;
  - for `RECORDED`: the sum of all `UNPAID` and `PENDING_VERIFY` shares.
- Rows are ordered by `occurredOn` desc, then `expenseId` desc, then reason in the order listed above.
- Only ACTIVE expenses and current-version shares count. `ADVANCED` and `SETTLED` never count.

## Domain Rules (pinned; tasks reference these by name)

- **M1 Settled.** A member is settled iff their `BlockerVO` list is empty.
  - The payer's own `ADVANCED` share never blocks, even while its `confirm_status` is still `PENDING`.
  - Open repair tickets reported by the member never block.
- **M2 Leave.**
  - The caller must not be the ADMIN. Otherwise → `INVALID_STATE` `Make someone else admin first.`
  - The caller must be settled (M1). Otherwise → `MEMBER_NOT_SETTLED`.
  - On success: `status='LEFT'`, `left_at=now`.
- **M3 Remove.**
  - The caller must be ADMIN. Otherwise → `FORBIDDEN_ACTION`.
  - The target must not be the caller. Otherwise → `INVALID_STATE` `You can't remove yourself.`
  - The target must be an ACTIVE member of the room. Otherwise → `NOT_FOUND`.
  - The target must be settled (M1). Otherwise → `MEMBER_NOT_SETTLED`.
  - On success, the same writes as M2.
- **M4 Make admin.**
  - The caller must be ADMIN. Otherwise → `FORBIDDEN_ACTION`.
  - The target must be an ACTIVE `MEMBER` other than the caller. Otherwise → `NOT_FOUND`, or `INVALID_STATE` for self.
  - In one transaction, the target becomes `ADMIN` and the caller becomes `MEMBER`.
- **M5 Under the room lock.** M2–M4 and M6 start with `roomMapper.lockById(roomId)`, then re-read membership and blockers. The checks in the `GET …/blockers` preview are advisory only.
  - The `MEMBER_NOT_SETTLED` response carries no list, because the error envelope has no data field. The web refetches `GET …/blockers` to show the latest list. This is how the plan implements spec §4.1's "返回 409 和最新的列表".
- **M6 Reset password.**
  - The caller must be ADMIN. Otherwise → `FORBIDDEN_ACTION`.
  - The target must be an ACTIVE member other than the caller. Otherwise → `NOT_FOUND`, or `INVALID_STATE` `Change your own password on the Account page.`
  - Generate a temporary password: 10 chars drawn with `SecureRandom` from `ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789`.
  - Store only the BCrypt hash. Set `must_change_password=1` and `token_version=token_version+1`.
  - Return the plain text only in this response. Never log it.
- **M7 Token version.**
  - `JwtService.issue(userId, tokenVersion)` writes the claim `tv`.
  - A token without `tv` (issued before V3) counts as `tv=0`, so the upgrade doesn't sign everyone out.
  - `AuthInterceptor` rejects the token with `UNAUTHORIZED` when `tv ≠ user.token_version`.
- **M8 Forced change gate.** When `user.must_change_password = 1`, every authenticated request → 403 `PASSWORD_CHANGE_REQUIRED`, except these two:
  - `GET /api/me`;
  - `PUT /api/me/password`.

  Open endpoints (login, invite preview) are unaffected. A token sent to `/api/invites/*/join` is gated too.
- **M9 Password change** (`PUT /api/me/password`).
  - The new password must pass `PasswordPolicy`. Otherwise → `VALIDATION` with the R15 messages.
  - **Forced mode** (`must_change_password=1`):
    - `currentPassword` is ignored.
    - The new password must not match the current (temporary) hash. Otherwise → `VALIDATION` `Choose a password different from the temporary one.`
  - **Normal mode:**
    - `currentPassword` is required and must match. Otherwise → `VALIDATION` `Current password is incorrect.` This must never be 401, because the web treats 401 as a sign-out.
  - In both modes, on success:
    - save the new hash;
    - set `must_change_password=0` and `token_version+1`;
    - return `AuthResult` with a token for the new version.
- **M10 Rejoin.** `RoomMemberMapper.reactivate` also clears `left_at`. "(left)" labels on the web follow the member's current status.
- **M11 Nobody is put in an expense after leaving.**
  - **Create.** `ExpenseServiceImpl.create` checks payer, participants and the creator (`requireActiveMember(roomId, creatorId, "You")` → `FORBIDDEN_ROOM`) **after** `roomMapper.lockById(roomId)`. Today the payer and participant check runs before the lock; move it.
  - **Update.** `ExpenseServiceImpl.update` calls `roomMapper.lockById(roomId)` **before** `expenseMapper.lockInRoom(...)`. Under that lock it re-checks that the caller is ACTIVE (otherwise → `FORBIDDEN_ROOM`), then keeps the existing R-15 checks.

## Review Focus

1. **Leaving while a roommate records a new expense that includes you.** The two must serialize. Either the expense is created first and the leave is then blocked, or the leave wins and the expense create gets 400 for a left participant. No ACTIVE expense may ever include a LEFT member whose `left_at` is earlier than the expense's `created_at`. Test: Task 2 `leave_concurrentWithExpenseCreate_neverIncludesLeftMember`.
2. **The member's other phone after a reset.** That phone still holds an old token. It must get 401 on its very next request, not keep working until the token expires. Tests:
   - Task 1 `changePassword_oldTokenRejected`;
   - Task 3 `resetPassword_oldTokenRejected`.
3. **Real users after the deploy.** Tokens issued before V3 have no `tv` and must keep working. Test: Task 1 `tokenWithoutTv_acceptedWhileVersionZero`.
4. **The temporary password is seen exactly once.**
   - The UI holds it only in the dialog's local state, from a mutation result. It is never in the query cache.
   - Closing the dialog drops it.
   - Reopening the menu never shows it again.

   Test: Task 5 `resetPassword_showsTemporaryPasswordOnce`.
5. **Where you land after leaving.**
   - If you have another room, you go to that room.
   - With no other room, you land on `/join`, never on a blank page or the "no access" card.

   Test: Task 5 `leave_lastRoom_goesToJoin`, `leave_otherRoom_goesThere`.

---

## File Structure

```
server/tongshe-server/src/main/resources/db/migration/V3__member_management.sql
server/tongshe-pojo/src/main/java/com/tongshe/pojo/
  entity/User.java (+tokenVersion, +mustChangePassword)   entity/RoomMember.java (+leftAt)
  dto/PasswordChangeDTO.java
  vo/{BlockerVO,TemporaryPasswordVO}.java   vo/UserVO.java, vo/MeVO.java (+mustChangePassword)
server/tongshe-common/.../exception/ErrorCode.java (+2 codes)
server/tongshe-server/src/main/java/com/tongshe/
  controller/{MemberController,AccountController}.java
  service/{MemberService,AccountService}.java
  service/impl/{MemberServiceImpl,AccountServiceImpl,TemporaryPasswords}.java
  service/impl/{JwtService,AuthServiceImpl,InviteServiceImpl,ExpenseServiceImpl}.java (changed)
  web/AuthInterceptor.java (changed)
  mapper/{UserMapper,RoomMemberMapper}.java + XML (changed), mapper/MemberBlockerMapper.java + XML
server/tongshe-server/src/test/java/com/tongshe/
  auth/{TokenVersionTest,PasswordChangeTest}.java
  room/{MemberBlockersTest,MemberLeaveRemoveTest,MemberAdminTest,ResetPasswordTest}.java
  service/impl/TemporaryPasswordsTest.java
  support/Fixtures.java (tokenFor reads token_version)
web/src/
  api/types.ts, api/client.ts, api/hooks/{useMemberBlockers,useMemberActions,useChangePassword}.ts
  auth/{AuthProvider,RequireAuth}.tsx (forced-change redirect)
  features/account/{ChangePasswordPage,AccountPage,PasswordFields}.tsx
  features/members/{MembersPage,MemberMenu,BlockersDialog,ResetPasswordDialog,ConfirmMemberDialog}.tsx
  features/expenses/expenseSchema.ts (stale amount fix)
  components/layout/Sidebar.tsx (account link)   App.tsx (routes)
web/scripts/walkthrough.mjs, Readme.md
```

---

## Backend

### Task 1: V3, token versions, forced-change gate, change own password

**Files:**
- Create:
  - `V3__member_management.sql`
  - `dto/PasswordChangeDTO.java` (`String currentPassword, String newPassword`)
  - `controller/AccountController.java`
  - `service/AccountService.java`, `service/impl/AccountServiceImpl.java`
- Modify:
  - `entity/User.java`, `entity/RoomMember.java`, `vo/UserVO.java`, `vo/MeVO.java`
  - `ErrorCode.java` (both new codes)
  - `JwtService.java`, `AuthInterceptor.java`, `AuthServiceImpl.java`, `InviteServiceImpl.java`
  - `UserMapper.java` + XML (select the new columns; add `updatePassword(id, hash, mustChange)`, which also does `token_version = token_version + 1`)
  - `support/Fixtures.java` (`tokenFor` reads `token_version` and issues with it)
- Test: `auth/TokenVersionTest.java`, `auth/PasswordChangeTest.java`

**Interfaces:**
- Produces:
  - `JwtService.issue(long userId, int tokenVersion) → String`;
  - `JwtService.parse(String) → Optional<TokenClaims>` with `record TokenClaims(long userId, int tokenVersion)`, where a missing `tv` gives 0;
  - `UserMapper.updatePassword(long id, String hash, boolean mustChange) → int`;
  - `AccountService.changePassword(long userId, PasswordChangeDTO) → AuthResult`.

- [ ] **Step 1: Write the migration.**

  ```sql
  ALTER TABLE `user` ADD COLUMN token_version INT NOT NULL DEFAULT 0,
                     ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0;
  ALTER TABLE room_member ADD COLUMN left_at DATETIME(3) NULL;
  ```

- [ ] **Step 2: Write the failing tests.**

  `TokenVersionTest`:
  - `tokenWithoutTv_acceptedWhileVersionZero`: build a token with the same key and only `uid`, `iat` and `exp`; `GET /api/me` → 200.
  - `tokenWithOldTv_rejected`: `UPDATE user SET token_version=1`, then use an old (tv 0) token → 401 `UNAUTHORIZED`.
  - `mustChange_gatesEverythingButMeAndPassword`: with `must_change_password=1`:
    - `GET /api/me` → 200, `mustChangePassword: true`;
    - `GET /api/rooms/{id}/overview` → 403 `PASSWORD_CHANGE_REQUIRED`;
    - `PUT /api/me/password` is reachable.
  - `login_returnsMustChangePassword`.

  `PasswordChangeTest`:
  - `changePassword_wrongCurrent_400`: msg `Current password is incorrect.`, and the response is not 401.
  - `changePassword_tooShort_400`.
  - `changePassword_success_returnsWorkingToken`.
  - `changePassword_oldTokenRejected`: the token used before the change → 401.
  - `forcedChange_ignoresCurrentAndClearsFlag`.
  - `forcedChange_sameAsTemporary_400`: msg `Choose a password different from the temporary one.`
  - `changePassword_canSignInWithNewPasswordOnly`.
- [ ] **Step 3: Run** from `server/`:

  ```
  mvn -q -pl tongshe-server -am verify -Dtest='TokenVersionTest,PasswordChangeTest' -Dsurefire.failIfNoSpecifiedTests=false
  ```

  Expected: FAIL (unknown columns or endpoint).
- [ ] **Step 4: Implement M7, M8 and M9.**
  - `AuthInterceptor` already calls `userMapper.findById`. Compare `tv` there, then apply the M8 gate. Match the path with the existing `AntPathMatcher`, checking the method plus the path.
  - Every caller of `issue` passes the user's `tokenVersion`: login, invite join, `Fixtures.tokenFor`.
- [ ] **Step 5: Run** both tests, then the full `mvn -q verify`. Expected: PASS, with every earlier test still green.
- [ ] **Step 6: Commit** `feat(server): token versions, forced password change and change own password`.

### Task 2: Blockers, leave, remove, make admin, expense locking

**Files:**
- Create:
  - `vo/BlockerVO.java`
  - `mapper/MemberBlockerMapper.java` + XML
  - `controller/MemberController.java`
  - `service/MemberService.java`, `service/impl/MemberServiceImpl.java`
- Modify:
  - `RoomMemberMapper.java` + XML:
    - `markLeft(roomId, userId, at) → int`, only where `status='ACTIVE'`;
    - `updateRole(roomId, userId, role) → int`;
    - `reactivate` sets `left_at = NULL`.
  - `ExpenseServiceImpl.java` (M11)
- Test: `room/MemberBlockersTest.java`, `room/MemberLeaveRemoveTest.java`, `room/MemberAdminTest.java`

**Interfaces:**
- Consumes: `Fixtures`, `DesignSample`, and the `PaymentFlowTest` concurrency pattern (`CountDownLatch` + `ExecutorService`).
- Produces:
  - `MemberService.blockers(long userId) → List<BlockerVO>`;
  - `MemberService.leave()`;
  - `MemberService.remove(long userId) → RoomVO`;
  - `MemberService.makeAdmin(long userId) → RoomVO`.
  - Task 3 adds `resetPassword` to this service.

- [ ] **Step 1: Write the failing tests.**

  `MemberBlockersTest`. Set up shares through the HTTP API, using `DesignSample` helpers or the equivalent:
  - `blockers_unpaidShare`: A records 100 split A, B; B confirms → B's list has one row, `UNPAID` 50.00.
  - `blockers_paymentPending`: B pays → B has `PAYMENT_PENDING` 50.00; A has `TO_VERIFY` 50.00.
  - `blockers_payerOwed`: an unconfirmed B share → A has `OWED` 50.00.
  - `blockers_recordedOnly`: A records with payer C and participants B, C; B is unpaid → A has `RECORDED` 50.00, and C has `OWED`.
  - `blockers_payerAdvancedPendingConfirmDoesNotBlock`: A records with payer C and participant C only → C's list is empty, A's list is empty.
  - `blockers_voidedExpenseIgnored`.
  - `blockers_settledAfterVerify_empty`.
  - `blockers_otherMemberAsNonAdmin_403`: B asks for C's list → 403 `FORBIDDEN_ACTION`. The admin may ask for anyone's list.

  `MemberLeaveRemoveTest`:
  - `leave_settled_becomesLeftAndLosesAccess`: B leaves → then `GET /api/rooms/{id}` as B → 403 `FORBIDDEN_ROOM`. The DB row has `status='LEFT'` and `left_at` set.
  - `leave_unsettled_409`: `MEMBER_NOT_SETTLED`, and B is still ACTIVE.
  - `leave_admin_409`: `INVALID_STATE` `Make someone else admin first.`
  - `remove_byAdmin_settled_ok`.
  - `remove_byMember_403`.
  - `remove_self_409`.
  - `remove_unknownOrLeft_404`.
  - `remove_unsettled_409`.
  - `rejoin_afterLeave_clearsLeftAtAndBearsNoOldExpenses`: B leaves, A records an expense, B rejoins with an invite → B has no share in it; `left_at` is NULL.
  - `leave_concurrentWithExpenseCreate_neverIncludesLeftMember`: B is settled. In parallel, B leaves and A creates an expense with participants A, B (20 iterations, fresh data each). After each iteration, either:
    - the expense exists and B's leave got 409; or
    - B is LEFT and the create got 400 with the left-participant message.

    Never both succeed.
  - `review_reporterLeftViaLeave_adminAccepts`: B reports a repair, B leaves through the endpoint, the ticket reaches REVIEW → the admin accepts → 200. B → 403.

  `MemberAdminTest`:
  - `makeAdmin_swapsRoles`: `RoomVO.members` shows B as ADMIN and A as MEMBER. A can no longer call remove → 403.
  - `makeAdmin_byMember_403`.
  - `makeAdmin_self_409`.
  - `makeAdmin_leftUser_404`.
  - `update_takesRoomLockBeforeExpense`: an update that adds a participant who left between the page load and the submit → 400 with the R-15 left message, and the expense is unchanged.
- [ ] **Step 2: Run** `-Dtest='Member*Test'`. Expected: FAIL (404).
- [ ] **Step 3: Implement.**
  - **Blockers SQL.** The `MemberBlockerMapper` query is a `UNION ALL` of the five reasons (M1 / `BlockerVO`):
    - It runs over `expense e JOIN expense_share s ON s.expense_id=e.id AND s.expense_version=e.version`, `WHERE e.room_id=? AND e.status='ACTIVE'`.
    - `RECORDED` excludes expenses already returned under another reason for that user.
  - **Service.** It applies M2–M5.
  - **Controller.** Paths are as in the contract.
  - **M11.** Move the checks in `ExpenseServiceImpl` and add the room lock.
- [ ] **Step 4: Run** the three test classes, then the full suite. Expected: PASS, with every expense, payment and repair test still green.
- [ ] **Step 5: Commit** `feat(server): leave, remove and hand over admin, blocked until settled`.

### Task 3: Reset password

**Files:**
- Create: `service/impl/TemporaryPasswords.java`, `vo/TemporaryPasswordVO.java` (`String temporaryPassword`)
- Modify: `MemberService(Impl).java` (`resetPassword`), `MemberController.java`
- Test: `service/impl/TemporaryPasswordsTest.java` (pure), `room/ResetPasswordTest.java`

**Interfaces:**
- Consumes: `UserMapper.updatePassword(id, hash, true)` from Task 1.
- Produces:
  - `TemporaryPasswords.generate(SecureRandom) → String`, static;
  - `MemberService.resetPassword(long userId) → TemporaryPasswordVO`.

- [ ] **Step 1: Write the failing tests.**

  `TemporaryPasswordsTest`:
  - Over 1,000 draws: the length is 10; every char is in the M6 alphabet; `PasswordPolicy.lengthOk` holds; `tooManyBytes` never holds.
  - Two consecutive draws differ.

  `ResetPasswordTest`:
  - `resetPassword_returnsWorkingTemporaryPassword`: log in with it → 200 and `mustChangePassword: true`.
  - `resetPassword_oldTokenRejected`: B's earlier token → 401.
  - `resetPassword_thenForcedChange_flow`: the overview → 403 `PASSWORD_CHANGE_REQUIRED`; `PUT /api/me/password` → 200; the overview with the new token → 200.
  - `resetPassword_byMember_403`.
  - `resetPassword_self_409`.
  - `resetPassword_leftMember_404`.
  - `resetPassword_otherRoomUser_404`.
- [ ] **Step 2: Run** `-Dtest='TemporaryPasswordsTest,ResetPasswordTest'`. Expected: FAIL.
- [ ] **Step 3: Implement M6.**
  - Use the room lock (M5).
  - The plain password appears only in the returned VO; there is no log line with it.
- [ ] **Step 4: Run** both test classes, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): admin resets a member's password`.

## Web

### Task 4: Forced password change, Account page, sidebar link

**Files:**
- Create:
  - `features/account/PasswordFields.tsx`: new and confirm fields, reusing the R15 zod rules from `registerSchema.ts`;
  - `features/account/ChangePasswordPage.tsx`, `features/account/AccountPage.tsx`;
  - `api/hooks/useChangePassword.ts`.
- Modify:
  - `api/types.ts` (`mustChangePassword` on `MeVO` and `UserVO`);
  - `api/client.ts`: on 403 `PASSWORD_CHANGE_REQUIRED`, dispatch `window` event `tongshe:password-change-required`;
  - `auth/AuthProvider.tsx`: on that event, refetch `/me`;
  - `auth/RequireAuth.tsx`: when `me.mustChangePassword`, `<Navigate to="/change-password" replace />`, unless already there;
  - `App.tsx`: add routes `/change-password`, inside `RequireAuth` but outside the room shell, and `/rooms/:roomId/account`;
  - `components/layout/Sidebar.tsx`: the avatar and name block becomes a link to `/rooms/:roomId/account`, `aria-label="Account settings"`; the sign-out button stays.
- Test: `features/account/ChangePasswordPage.test.tsx`, `features/account/AccountPage.test.tsx`, `auth/RequireAuth.test.tsx` (extend), `components/layout/Sidebar.test.tsx` (extend)

**Interfaces:**
- Consumes: `PUT /api/me/password` → `AuthResult`; `useAuth().loginWithToken(token)`.

**Copy:**
- **Forced page:**
  - title `Set a new password`;
  - subtitle `Your password was reset by the room admin. Choose a new one to continue.`;
  - fields `New password` and `Confirm new password`;
  - button `Save and continue`;
  - after success, go to `/`.
- **Account page:**
  - title `Account`;
  - subtitle `<name> · <account>`;
  - panel `Change password` with fields `Current password`, `New password` and `Confirm new password`, and button `Change password`;
  - success toast `Password changed. Other devices were signed out.`;
  - backend `VALIDATION` messages show under the matching field (`Current password is incorrect.` goes under Current password).

- [ ] **Step 1: Write the failing tests.**
  - `RequireAuth`:
    - `mustChange_redirectsToChangePassword`;
    - `mustChange_onChangePasswordPage_rendersIt`.
  - `ChangePasswordPage`:
    - `mismatch_showsError`;
    - `success_storesTokenAndGoesHome`: MSW returns a new token, and `token.get()` equals it;
    - `sameAsTemporary_showsBackendMessage`.
  - `AccountPage`:
    - `wrongCurrent_showsUnderField_andStaysSignedIn`: the token is not cleared;
    - `success_toastAndNewToken`.
  - `Sidebar`: `nameLinksToAccount`.
  - `client`: `passwordChangeRequired_dispatchesEvent`.
- [ ] **Step 2: Run** `cd web && npx vitest --run src/features/account src/auth src/components/layout src/api`. Expected: FAIL.
- [ ] **Step 3: Implement** per the copy above. Both pages use the login page's card layout and existing primitives.
- [ ] **Step 4: Run** the same tests, then `npx vitest --run && npm run build && npm run lint`. Expected: PASS. Lint shows only the 3 known warnings.
- [ ] **Step 5: Commit** `feat(web): forced password change and account page`.

### Task 5: Members page actions

**Files:**
- Create:
  - `api/hooks/useMemberBlockers.ts`: query key `['room', roomId, 'member', userId, 'blockers']`, `enabled` only while a dialog is open, `staleTime: 0`;
  - `api/hooks/useMemberActions.ts`: mutations `leave`, `remove`, `makeAdmin`, `resetPassword`. On success they invalidate `['room', roomId]` and refetch `me`;
  - `features/members/MemberMenu.tsx`: a Radix Popover "⋯" trigger with `aria-label="Actions for <name>"` and three buttons;
  - `features/members/BlockersDialog.tsx`;
  - `features/members/ConfirmMemberDialog.tsx`;
  - `features/members/ResetPasswordDialog.tsx`.
- Modify:
  - `features/members/MembersPage.tsx`: the menu and the `Leave room` button in the rows, and the Room access copy;
  - `api/types.ts`: `BlockerVO`, `TemporaryPasswordVO`.
- Test: `features/members/MembersPage.test.tsx` (extend), `features/members/BlockersDialog.test.tsx`, `features/members/ResetPasswordDialog.test.tsx`

**Copy and behaviour** (spec §4.1):

- **Rows.**
  - The ADMIN sees the menu on every other member's row: `Reset password`, `Make admin`, `Remove from room`.
  - A MEMBER sees `Leave room` (secondary button) on their own row.
  - On the ADMIN's own row, `Leave room` is disabled. Its tooltip is `Make someone else admin first.`, or `You're the only member of this room.` when nobody else is active.
- **Leave or remove click.** Open a dialog and fetch the blockers.
  - While loading, show the dialog with a spinner.
  - **Non-empty list:**
    - The title is `You can't leave yet` for yourself, or `<Name> can't leave yet` for someone else.
    - The body says `Settle these first:`, then one row per blocker. Each row is a link to `/rooms/:roomId/expenses/:expenseId`, reading `<title>: <text>`. The `<text>` comes from `reason`:
      - `UNPAID` → `¥X not paid yet`
      - `PAYMENT_PENDING` → `¥X paid, waiting for verification`
      - `OWED` → `roommates still owe ¥X`
      - `TO_VERIFY` → `¥X from roommates to verify`
      - `RECORDED` → `recorded here, not settled yet`
    - The only button is `Close`.
  - **Empty list:** a confirm dialog.
    - Leaving yourself: title `Leave Room <no>?`, body `You'll lose access right away. Past shares and confirmations are kept.`, buttons `Leave room` and `Cancel`.
    - Removing someone: title `Remove <Name> from Room <no>?`, body `They'll lose access right away. Past shares and confirmations are kept.`, buttons `Remove` and `Cancel`.
  - **The action returns 409 `MEMBER_NOT_SETTLED`:** refetch the blockers and switch the dialog to the list.
- **After leaving.** Refetch `me`. If it lists another room, navigate there; otherwise go to `/join`.
- **Make admin.** A confirm dialog:
  - title `Make <Name> the room admin?`;
  - body `You'll become a room member. Only the admin can invite roommates, remove members and reset passwords.`;
  - buttons `Make admin` and `Cancel`.
- **Reset password.** Two steps:
  1. Confirm: title `Reset <Name>'s password?`, body `They'll be signed out everywhere and must choose a new password after signing in with a temporary one.`, buttons `Reset password` and `Cancel`.
  2. Result:
     - title `Temporary password for <Name>`;
     - the password in a monospace box;
     - a `Copy` button that reads `Copied` for 2 s;
     - the line `Send it to <Name> in WeChat. It won't be shown again.`;
     - a `Done` button.

     The password lives only in the dialog's state, taken from the mutation result. Closing the dialog clears it.
- **Room access card.**
  - Delete the paragraph `Technicians see assigned tickets only, not member accounts or payment receipts.`
  - Keep the headline and `Leaving the room ends access. Past shares and confirmations are kept.`
- **Errors.** Other errors use the existing toast, with the backend `msg`.

- [ ] **Step 1: Write the failing tests.** Use MSW; reuse the fixtures in `test/fixtures.ts` and the existing `MembersPage.test.tsx` setup.
  - `admin_seesMenuOnOthersOnly`.
  - `member_seesLeaveOnOwnRowOnly`.
  - `admin_leaveDisabledWithHint`.
  - `leave_blocked_listsBlockersWithLinks`: covers all five reason texts.
  - `leave_settled_confirmThenLeave`.
  - `leave_409_switchesToList`.
  - `leave_lastRoom_goesToJoin`.
  - `leave_otherRoom_goesThere`.
  - `remove_confirmCopy`.
  - `makeAdmin_confirmThenRefetchRoom`.
  - `resetPassword_showsTemporaryPasswordOnce`: after `Done`, reopening the menu and the dialog shows the confirm step, not the old password.
  - `resetPassword_copyButton`.
  - `roomAccess_noTechnicianCopy`.
- [ ] **Step 2: Run** `npx vitest --run src/features/members`. Expected: FAIL.
- [ ] **Step 3: Implement** per the copy and behaviour above.
- [ ] **Step 4: Run** the members tests, then the whole web suite, build and lint. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): leave, remove, hand over admin and reset passwords on the members page`.

### Task 6: Stale amount in the re-confirm check

**Files:**
- Modify: `web/src/features/expenses/expenseSchema.ts` (`sameReconfirmFields`)
- Test: `web/src/features/expenses/expenseSchema.test.ts` (extend the `members who left (R-15)` block)

- [ ] **Step 1: Write the failing tests.**
  - `itemsChangeTotal_withLeftParticipant_isBlocked`:
    - The loaded expense has items summing to `104.00`, `amount '104.00'`, and a participant who left.
    - The edited values keep `amount '104.00'` but have items summing to `110.00`.
    - Expect the left-member error on participants.
  - `itemsRenamed_sameTotal_withLeftParticipant_allowed`: no error.
- [ ] **Step 2: Run** `npx vitest --run src/features/expenses/expenseSchema.test.ts`. Expected: the first test FAILs.
- [ ] **Step 3: Implement.** `sameReconfirmFields` compares the *effective* amounts:
  - with items, `sumItems(items)` in cents;
  - without items, `centsOf(amount)`.

  Use this for both `a` and `b`. When amounts are locked (`lockAmounts`), the existing path is unchanged.
- [ ] **Step 4: Run** the test, then the full web suite. Expected: PASS.
- [ ] **Step 5: Commit** `fix(web): re-confirm check uses the item total`.

### Task 7: Walkthrough and README

**Files:**
- Modify: `web/scripts/walkthrough.mjs`, `Readme.md`

- [ ] **Step 1: Add walkthrough step 11, `members`.** Run it after step 10 and before the cross-check, on the same fresh DB:
  1. Lin records "Snacks" 20.00 split Lin and Zhou.
  2. Zhou opens Room & members and clicks `Leave room`. The dialog lists `Snacks` (not paid yet), and its link opens the expense.
  3. Zhou confirms and pays, and Lin verifies.
  4. Zhou leaves and lands on `/join`.
  5. Lin re-invites Zhou, and Zhou rejoins.
  6. Lin resets Zhou's password and reads the temporary password from the dialog.
  7. Zhou signs in with it and is sent to `Set a new password`.
  8. Zhou saves a new password and lands on the overview.
  9. Lin makes Zhou admin, then Zhou makes Lin admin again.

  Keep the cross-check step green. Adjust its expectations if "Snacks" changes the month totals, with the same comparison as before.
- [ ] **Step 2: Update `Readme.md`.**
  - In `## Status`, phase 3 part 1 is done.
  - Add a short "Members" paragraph covering the leave and remove rules, the admin handover, and the reset flow ("the admin sends the temporary password in WeChat").
- [ ] **Step 3: Run the walkthrough** on a throwaway DB, exactly as the README's "End-to-end walkthrough" section describes. Expected: every step passes. Stop everything you started.
- [ ] **Step 4: Commit** `test(web): walkthrough covers member management; docs`.

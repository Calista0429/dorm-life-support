# 同舍 · 第三期设计：成员管理、通知与邮件提醒、月度报表、实时更新、手机端

日期：2026-12-14 状态：待审批

## 1. 意图

第一期（基础、登录加入、概览、费用账本）和第二期（共同采购、维修工单）已完成并推送到 `main`。第三期把这个应用补成室友们能长期天天用的样子：

- **成员管理**：有人搬走、忘了密码、要换管理员时，不用改数据库。
- **通知与提醒**：该你处理的事会找到你，包括发邮件，而不是等你自己打开网页。
- **月度报表与导出**：每月花了多少、谁还欠多少一眼看清，能导出 Excel 对账。
- **实时更新**：室友的操作几秒内出现在你打开的页面上。
- **手机端**：所有页面在手机上都能顺利用完。室友多半会在手机上、甚至在微信里点开邮件链接。

背景与前两期相同（见 `2026-12-11-tongshe-phase1-design.md` §1）：

- 作品集项目，同时由用户和室友真实使用，记的是真钱。
- 付款在微信里完成，平台只记录和核实。
- 界面只做英文，邮件也是英文。
- 不谈部署。

用户在第二期结束时特别要求：第三期要用上 **Redis 做重复通知抑制**，并用 **POI 实现 Excel 导出**。用户原来的外卖项目（仓库首个提交 `64bbe17`）有 POI 导出营业数据，但没有 WebSocket 和定时任务。本期的做法与外卖课程里的写法有意对比（见 §3），这些对比也是面试时可以讲的点。

**分五块实现**：一份设计文档，五个实现计划，按顺序逐块实现、逐块验收：

1. 成员管理
2. 通知、提醒与邮件
3. 月度报表与导出
4. 实时更新（WebSocket）
5. 手机端

成员管理排第一，因为提醒和报表都依赖"谁还在房间里"。手机端排最后，这样前四块新做的页面也一起适配。

## 2. 目标、非目标、反目标

**目标**

- 管理员可以移除成员、重置密码、把管理员身份转给别人；成员可以自己退出、自己改密码。
- 有未结清的账时不能退出，也不能被移除，并说明还差哪几笔。
- 通知中心：待办和动态，已读未读，待办处理后自动完成。
- 新待办马上发邮件（免打扰时段顺延），每天定时发汇总；同一件事在间隔内只发一次，由 Redis 判断。
- 房间级的提醒设置：提醒时间、同一件事的间隔、免打扰时段，只有管理员能改。
- 月度报表页，以及按日期范围导出 xlsx。
- 打开着的页面实时更新，WebSocket 断开时退回轮询。
- 所有页面在 390 px 宽的手机上能完整使用。
- 一并处理前两期遗留的、与本期相关的小问题（§4.10）。

**非目标（本期不做）**

- **浏览器推送、微信推送、短信**。用户选择了"应用内 + 邮件"。生成通知和发送是分开的，以后加渠道不用返工。
- **退订开关、按类型选择邮件**：用户明确说先不做。不想收邮件的人不填邮箱，或者删掉已填的邮箱。
- **自助找回密码**（比如通过邮件重置链接）：本期只做管理员重置。
- **多个管理员**：一个房间只有一个管理员。
- **改姓名、改账号、注销账号、新建房间、修改房间信息**。
- **多台服务器**：WebSocket 连接只记在单台服务器的内存里；以后要扩展，再用 Redis 发布订阅。
- **离线可用、PWA、添加到主屏幕**。
- **报表**：不做 PDF，Excel 里不画图表，不在服务器上保存导出文件。
- **部署**。

**反目标（做了就算失败）**

- 有人带着没结清的账离开房间，导致账对不上，或者有人欠的钱再也没人能核实。
- 已退出或被移除的人还能看到房间的任何数据，包括通过 WebSocket 收到的推送。
- 同一件事在间隔内收到两封邮件；在免打扰时段收到待办邮件。
- 邮件发送失败导致业务操作失败；或者业务操作回滚了，邮件却发出去了。
- 邮件发给了没验证过的地址。
- 临时密码明文存储或能再次查看；重置或修改密码后，旧的登录仍然有效。
- 报表、导出的金额和账本对不上：同一个月、同一口径，数字必须一致。
- 导出文件里出现其他房间的数据，或凭证的链接。
- WebSocket 推送里带了业务数据，或推给了其他房间的人。
- 实时刷新把用户正在填的表单冲掉。
- 手机上有走不通的流程：按钮被遮住、表格超出屏幕又没法滑动、弹窗关不掉。
- Redis 不可用时业务操作失败。Redis 只影响邮件时机和实时更新，不影响记账。

## 3. 方案取舍（已与用户确认）

**成员有未结清的账时**

| 方案 | 结论 |
|---|---|
| **A：结清才能走**。有任何未结清的账，就不能退出，也不能被移除，页面列出卡住的那几笔 | **采用（用户选择）** |
| B：随时可以走，账留在系统里，别人付给他的钱由管理员代为核实，他欠的钱也要有人代登记 | 不采用：要多一套"代办"规则 |

**提醒发到哪里**

| 方案 | 结论 |
|---|---|
| 只在应用内（通知中心 + 角标） | 不采用：室友不打开网页就看不到，免打扰也就没有意义 |
| 浏览器推送 | 不采用：iPhone 必须先添加到主屏幕；推送必须走 HTTPS，手机上的效果要等上线后才能验证 |
| **应用内 + 邮件** | **采用（用户选择）**：手机上收得到，本地就能完整验证，去重和免打扰都有实际用途 |

**邮件什么时候发**

| 方案 | 结论 |
|---|---|
| A：只发每日汇总 | 不采用 |
| **B：新待办马上发（免打扰时段顺延到结束），再加每日汇总；同一件事在间隔内只发一次** | **采用（用户选择）** |

**手机端范围**

| 方案 | 结论 |
|---|---|
| **A：所有页面都能在手机上用**，有 Figma 手机稿的照稿做，其余按同一风格适配 | **采用（用户选择）** |
| B：只做 Figma 有稿的页面 | 不采用：邮件里的部分链接（比如核实收款）在手机上会很难操作 |

**和外卖课程写法的对比**（面试可讲）

| 外卖课程 | 本期 |
|---|---|
| `@ServerEndpoint` 把消息广播给所有在线的管理端，推完就丢 | 通知先写进数据库，有已读未读和历史；WebSocket 只按房间推"有变化"，带入场券鉴权 |
| `@Scheduled` 处理超时订单 | `@Scheduled` 发送邮件队列、生成每日汇总 |
| 没有去重 | Redis 键加过期时间：同一件事在间隔内只提醒一次 |
| POI `XSSFWorkbook` 导出营业数据 | 同样用 `XSSFWorkbook`，多个工作表，金额和日期用真正的数字、日期格式 |

## 4. 已决定的做法

沿用前两期的约定：时间存 UTC，不建外键，用 `room_id` 或上级记录限定访问范围，所有房间内接口走 `/api/rooms/{roomId}/…` 和房间成员拦截器，金额用 `BigDecimal`，时间从注入的 `Clock` 取。锁的顺序一律先房间、后其他行。

每块用自己的 Flyway 迁移文件，按块的顺序编号（`V3` 起）。

### 4.1 第 1 块：成员管理

**数据**

```sql
ALTER TABLE `user`
  ADD token_version        INT        NOT NULL DEFAULT 0,  -- 写进 JWT；改密码或重置时加一，旧登录全部失效
  ADD must_change_password TINYINT(1) NOT NULL DEFAULT 0;  -- 管理员重置后为 1，用户设好新密码后清零

ALTER TABLE room_member
  ADD left_at DATETIME(3) NULL;                            -- 退出或被移除的时间；重新加入时清空
```

**"结清"的定义**

在本房间所有**未作废**费用的**当前版本**份额里，只要下面任何一条成立，这个人就算没结清：

1. 他自己的份额是 `UNPAID` 或 `PENDING_VERIFY`。他垫付的那份是 `ADVANCED`，不算。
2. 他是垫付人的费用里，还有别人的份额是 `UNPAID` 或 `PENDING_VERIFY`。
3. 他是登记人（`created_by`）的费用还没有全部结清。*（我的决定：只有登记人能修改或作废费用，登记人走了，有异议的费用就没人能改了）*

以下情况已经被上面三条覆盖，或者不需要拦：

- **等核实的付款**：付款等核实时，份额是 `PENDING_VERIFY`。所以第 1、2 条已经包含"有付款在等他核实"和"他的付款在等别人核实"。
- **还没确认或有异议的份额**：只有已确认的份额才能付款（第一期规则），所以待确认（`PENDING`）或有异议（`DISPUTED`）的份额，付款状态一定是 `UNPAID`，已被第 1、2 条拦住。唯一的例外是垫付人自己那份：它是 `ADVANCED`，确认状态可能还是 `PENDING`。这份不涉及欠钱，所以不拦。*（我的决定）*
- **他报修的、还没关闭的工单**：不拦。报修人退出后由管理员验收，这是第二期已有的规则。
- **购买前的清单**：没有。第二期没做清单，所以不存在"他的草稿"。

第 3 条只看没结清的费用。他登记的费用全部结清后，他走了，这些费用就只读，没人再能修改或作废，因为只有登记人能做这两件事。费用已经结清，这样可以接受。*（我的决定）*

**管理员是唯一成员时**：房间里没有别的有效成员，管理员既不能退出，也没有人可以转让，"Make admin" 不显示。房间就这样保留。

**操作和规则**

| 操作 | 谁 | 规则 |
|---|---|---|
| 退出房间 | 普通成员本人 | 必须已结清。管理员不能退出，要先转让管理员身份 |
| 移除成员 | 管理员 | 必须已结清；不能移除自己 |
| 转让管理员（Make admin） | 管理员 | 对象必须是有效成员。在同一事务里，对方变成 ADMIN，自己变成 MEMBER |
| 重置密码 | 管理员 | 对象必须是本房间的有效成员，不能重置自己（自己改密码走账户页） |
| 修改自己的密码 | 任何登录用户 | 要输入当前密码 |

- **并发**：退出、移除、转让都在房间行锁下检查和修改。所有"把某人放进费用"的路径（新建、修改、复制）也必须在房间行锁下确认参与人和垫付人仍然有效。这样退出和新费用不会交错，不会出现已退出的人在退出后被加进新费用。
- **被拦下**：检查接口返回卡住的费用列表，每一条包括费用 id、编号、名称、原因和金额。原因有三种：他欠的钱没付，或付了没核实；别人欠他的钱没付，或付了没核实；他登记的费用没结清。真正执行时会在锁里再检查一次；这期间状态变了，就返回 409 和最新的列表。
- **退出之后**：
  - `status = LEFT`，写入 `left_at`。
  - 房间拦截器已经会拒绝他。他打开着的 WebSocket 连接被立即断开（第 4 块）。
  - 前端：如果他还在其他房间，就跳到那个房间；否则跳到 `/join`。
- **重新加入**：
  - 沿用第一期的邀请码重新激活，身份是 MEMBER，清空 `left_at`。
  - 不承担他不在期间的费用；重新加入后，马上就可以被加进新费用。
- **历史**：已退出的人在账本、费用详情、报表里显示为"姓名 (left)"。
  - "(left)" 跟着他**现在**的成员状态走：重新加入后，旧费用里也不再显示 "(left)"。
  - 第一期分摊快照的规则不变。

**重置密码**

- 生成 10 位临时密码，用去掉 0/O/1/I/l 这类易混字符的字母数字，符合第一期的密码规则。
- 只存 BCrypt 哈希。明文只在这一次响应里返回，弹窗显示一次，带复制按钮，关掉就再也看不到。
- 同时 `must_change_password = 1`，`token_version` 加一，这个人在所有设备上的登录立即失效。
- 通知本人（第 2 块）：站内通知，加上一封立即发送的安全提醒邮件，前提是他有已验证的邮箱。
- 用临时密码登录后：
  - 登录和 `/api/me` 的响应带 `mustChangePassword: true`。
  - 用的就是普通 token，不另发受限的 token。此时后端除了 `GET /api/me` 和设置新密码的接口，其他接口一律返回 403 `PASSWORD_CHANGE_REQUIRED`，`POST /api/ws/ticket` 也不例外。
  - 前端在渲染任何房间页面之前，先根据 `/me` 跳到改密码页，所以启动时不会去调房间接口。任何接口返回 `PASSWORD_CHANGE_REQUIRED` 时，也同样跳过去。
  - 前端跳到全屏的 "Set a new password" 页面（登录页的版式）。只填新密码和确认，不再要求输入临时密码。新密码不能和临时密码相同。
  - 设置成功后清零 `must_change_password`，`token_version` 加一，响应里返回新的 token。
- 登录页的 "Forgot password?" 提示保持"请联系管理员重置"。

**登录失效**

- JWT 加一个 `tv` 声明，值为 `token_version`。`AuthInterceptor` 本来就会按 id 查用户，顺带比较 `tv`，不一致就返回 401。
- 自己改密码：要输入当前密码，`token_version` 加一，返回新 token。当前设备保持登录，其他设备退出。

**成员页**（`/rooms/:roomId/members`，Figma 28 `16:2954`，在第一期的基础上加操作）

- 每位室友一行，显示角色标签。管理员在其他人那一行看到 "⋯" 菜单：Reset password、Make admin、Remove from room。
- 普通成员在自己那一行看到 "Leave room"。管理员那一行的 "Leave room" 不可用，提示 "Make someone else admin first."。
- 点退出或移除时，先调检查接口：
  - 有卡住的费用：弹窗标题为 "<姓名> can't leave yet"，列出 "Settle these first:" 和每一笔，点一下就能跳到对应费用。
  - 没有：弹窗确认，例如 "Leave Room 602? You'll lose access right away. Past shares and confirmations are kept."。
- 右侧的 "Room access" 卡片：
  - 去掉 "Technicians see assigned tickets only…"，第二期已决定师傅没有账号。
  - 去掉 "View access denied example" 按钮。
  - 保留 "Leaving the room ends access. Past shares and confirmations are kept."。

**账户页**（`/rooms/:roomId/account`，Figma 里没有，按现有风格做）

- 从左下角的用户菜单进入，本块先做"修改密码"一节：当前密码、新密码、确认新密码。
- 邮箱一节由第 2 块加。

**一并修复的遗留问题**

- 采购明细算出总额后，表单里的 `values.amount` 不会跟着更新，导致 `sameReconfirmFields`（`expenseSchema.ts`）误判"金额没变"。本块让成员退出成为真实场景，R-15 的检查从此会被触发，所以必须修。修改后，从明细求和得到的总额要参与比较，并补测试。
- 报修人已退出、改由管理员验收的流程，之前只用 SQL 造数据测过。本块用真实的退出流程补集成测试。

### 4.2 第 2 块：通知、提醒与邮件

**数据**

```sql
notification
  id          BIGINT PK
  room_id     BIGINT NOT NULL
  user_id     BIGINT NOT NULL          -- 接收人
  type        VARCHAR(24) NOT NULL     -- 见下表
  todo        TINYINT(1) NOT NULL      -- 1 = 待办，0 = 动态
  todo_key    VARCHAR(64) NULL         -- 待办才有，例如 confirm:123、verify:45、review:7
  title       VARCHAR(100) NOT NULL    -- 生成时写好的英文文案，之后不随改名而改写
  body        VARCHAR(200) NOT NULL
  link        VARCHAR(200) NOT NULL    -- 应用内路径，例如 /rooms/1/expenses/123
  actor_id    BIGINT NULL
  created_at  DATETIME(3) NOT NULL
  read_at     DATETIME(3) NULL
  done_at     DATETIME(3) NULL         -- 待办被处理的时间
  -- INDEX(user_id, room_id, created_at)；INDEX(user_id, todo_key)

email_outbox
  id          BIGINT PK
  user_id     BIGINT NOT NULL
  room_id     BIGINT NULL
  kind        VARCHAR(12) NOT NULL     -- TODO / DIGEST / SECURITY
  todo_key    VARCHAR(64) NULL         -- TODO 才有，用于去重和"是否已处理"检查
  subject     VARCHAR(150) NOT NULL
  body        TEXT NOT NULL            -- 纯文本
  send_after  DATETIME(3) NOT NULL     -- 免打扰时段内产生的，顺延到免打扰结束
  status      VARCHAR(10) NOT NULL     -- PENDING / SENT / SKIPPED / FAILED
  attempts    INT NOT NULL DEFAULT 0
  last_error  VARCHAR(200) NULL
  created_at  DATETIME(3) NOT NULL
  sent_at     DATETIME(3) NULL
  -- INDEX(status, send_after)

ALTER TABLE `user` ADD email VARCHAR(254) NULL;   -- 只存已验证的邮箱

ALTER TABLE room                                   -- 提醒设置，整个房间共用
  ADD reminder_time         TIME NOT NULL DEFAULT '09:00:00',
  ADD reminder_interval_h   INT  NOT NULL DEFAULT 24,
  ADD quiet_start           TIME NOT NULL DEFAULT '22:00:00',
  ADD quiet_end             TIME NOT NULL DEFAULT '08:00:00',
  ADD last_digest_on        DATE NULL;             -- 当天的汇总已经生成过
```

提醒设置直接作为 `room` 的列，不另建表。*（我的决定：一对一、有默认值，已有房间自动得到默认设置）*

**通知类型与接收人**

自己做的操作不会通知自己。只通知房间里的有效成员。

| 发生的事 | 接收人 | 类型 | 待办的 key |
|---|---|---|---|
| 新费用 | 份额待确认的参与人（登记人自己的份额已自动确认） | 待办 `CONFIRM_SHARE` | `confirm:{expenseId}` |
| 费用修改、需要重新确认 | 需要重新确认的参与人 | 待办，复用同一个 key：更新文案，重新标成未读、未完成 | `confirm:{expenseId}` |
| 费用修改、不需要重新确认 | 不通知 *（我的决定：避免刷屏）* | — | — |
| 份额有异议 | 登记人 | 待办 `RESOLVE_DISPUTE` | `dispute:{expenseId}` |
| 登记付款 | 收款人（垫付人） | 待办 `VERIFY_PAYMENT` | `verify:{paymentId}` |
| 付款被退回 | 付款人 | 待办 `PAY_AGAIN` | `pay:{shareId}` |
| 付款已核实 | 付款人 | 动态 | — |
| 费用作废 | 参与人和垫付人 | 动态；同时关闭这笔费用的所有待办 | — |
| 新报修 | 其他有效成员 | 动态 | — |
| 工单进入待验收 | 报修人；报修人已退出时给管理员 | 待办 `REVIEW_REPAIR` | `review:{repairId}` |
| 工单其他进展（受理、开始、退回、补充说明、验收通过、撤回） | 报修人 | 动态 | — |
| 有人加入、退出、被移除 | 其他有效成员 | 动态 | — |
| 管理员转让 | 新管理员和其他成员 | 动态 | — |
| 密码被重置 | 本人 | 动态，加一封立即发送的安全邮件 | — |

- **同一件事只留一条待办**：同一个人、同一个 `todo_key` 已有未完成的待办时，就更新那一条，不再插入新的。
- **待办何时完成**：处理待办的操作会在同一事务里把对应待办的 `done_at` 写上：
  - 确认份额 → `confirm`
  - 修改或作废费用 → `dispute`
  - 核实或退回付款 → `verify`
  - 重新登记付款 → `pay`
  - 验收通过、退回或撤回工单 → `review`
  - 作废费用 → 这笔费用的所有待办
- **管理员转让时**：旧管理员那些"代已退出的报修人验收"的待办关闭，给新管理员各建一条。
- **标记已读不等于完成**：通知中心里，已完成的待办显示 "Done"，也不会再提醒。
- **生成时机**：通知和业务修改在**同一个事务**里写入，要么都成功，要么都不写。
- **不补历史**：上线前已经存在的待办，比如还没确认的份额、待验收的工单，不补建通知，通知中心从上线后开始记录。这些待办照样会出现在概览页和每日汇总里，因为这两处都看实时数据。*（我的决定：补建需要为历史数据生成文案，收益很小）*
- **文案**：生成时就写好英文文案和链接。文案按 Figma 23 的语气，例如 "Confirm December electricity" / "Zhou Yu recorded ¥248.60. Your share is ¥62.15."。

**邮箱**（账户页的 "Email" 一节）

- 填写邮箱 → 发送 6 位验证码 → 输入验证码 → 验证通过才写进 `user.email`。
- 验证码存在 Redis：key 是 `tongshe:email-code:{userId}`，内容是邮箱、验证码哈希和尝试次数，10 分钟过期，最多尝试 5 次。同一个人 60 秒内只能发一次（`tongshe:email-code-cooldown:{userId}`）。
- 验证码邮件在请求里直接发送，不进队列。发送失败就提示 "Couldn't send the code. Try again."。
- 可以删除邮箱，删除后只在应用内提醒。邮箱不要求唯一。

**发送队列**（`@Scheduled`，每分钟一次）

- 业务事务里，给有已验证邮箱的接收人写一行 `email_outbox`。`send_after` 是当前时间；如果当前时间在房间的免打扰时段内，就顺延到免打扰结束（房间时区）。
- 定时任务取出 `PENDING` 且 `send_after` 已到的行，逐行处理：
  1. `TODO` 类：先查这件事是否还没处理（用实时数据，不看通知行）。已经处理了就标 `SKIPPED`。
  2. `TODO` 类：在 Redis 上 `SET tongshe:remind:{userId}:{todoKey} NX EX <间隔秒数>`。没设上，说明间隔内已经提醒过，标 `SKIPPED`。
  3. 发送前再读一次用户的邮箱。邮箱已删除就标 `SKIPPED`。
  4. 发送成功标 `SENT`。
  5. 发送失败：`attempts` 加一，按 1、5、15、60 分钟退避重试，第 5 次失败标 `FAILED`。`TODO` 类失败时删掉刚设的 Redis 键，让每日汇总还能带上这件事。
- `SECURITY` 类不受免打扰和去重限制。
- **Redis 不可用时**：`TODO` 和 `DIGEST` 行保持 `PENDING`，下一分钟再试。宁可晚发，不重复发。`SECURITY` 照常发。业务操作不读 Redis，所以不受影响。

**每日汇总**

- 同一个定时任务里检查：对每个房间，如果房间时区的当前时间已经过了 `reminder_time`，而且 `last_digest_on` 不是今天，就生成汇总。
- 用条件更新 `last_digest_on` 抢到"今天由我来生成"，保证一天只生成一次。
- 对每个有已验证邮箱的有效成员：
  1. 用实时数据查出他还没处理的事，包括：
     - 与概览页口径相同的待办：待确认的份额、待核实的付款、被退回待重付的份额、待他验收的工单、待他处理的异议；
     - **已确认但还没付的份额**（用户选择）：写成 "Pay Zhou Yu ¥62.15 for December electricity"，Redis 键用 `pay:{shareId}`，与"被退回待重付"共用。这一类只进每日汇总，不发即时邮件，也不在通知中心生成通知，因为概览页已经显示 "To pay"。
  2. 对每一件 `SET NX` 它的 Redis 键。设上的才列进汇总，设不上说明间隔内提醒过，跳过。
  3. 列表不为空，就写一封 `DIGEST`，立即发送。
- Redis 不可用时不更新 `last_digest_on`，下一分钟再试。
- 提醒时间不能落在免打扰时段里，保存设置时校验。
- **去重的效果**（用户在讨论时认可的例子）：
  - 晚上 8 点收到一封"请确认电费"，第二天 09:00 的汇总不再列它，因为 24 小时还没到。
  - 再下一天 09:00 时它的键已经过期；如果还没处理，就会列进汇总。
  - 所以，在汇总时间之后才产生的待办，下一次出现在邮件里，最多要隔将近两天。这是有意的：宁可少发，不重复发。
- **按房间汇总**：每个房间各自按自己的设置和时区生成汇总。同一个人在两个房间都有待办时，会收到两封。几乎没有人同时在两个房间，所以不合并。*（我的决定）*
- **安全邮件不属于任何房间**：`SECURITY` 类邮件的 `room_id` 为空，不看任何房间的设置。

**邮件内容**（纯文本，英文）

```
Subject: Tongshe · Confirm December electricity

Zhou Yu recorded ¥248.60 for December electricity. Your share is ¥62.15.
Open: https://<app>/rooms/1/expenses/123

You get this because your email is on your Tongshe account. Remove it on the Account page to stop emails.
```

```
Subject: Tongshe · 2 things waiting for you in Room 602

Hi Zhou Yu,
• Confirm December electricity: your share is ¥62.15
• Verify Chen Yi's payment of ¥26.00 for Cleaning supplies
Open Tongshe: https://<app>/rooms/1/notifications
```

链接的前缀来自配置 `tongshe.app.base-url`（环境变量 `TONGSHE_APP_URL`，默认 `http://localhost:5173`）。

**提醒设置**（通知页右侧，Figma 23）

- 三项：
  - Automatic reminder time：30 分钟一档，默认 09:00。
  - Interval for the same item：12 / 24 / 48 小时，默认 24。
  - Quiet hours：开始和结束各一个 30 分钟一档的下拉，可以跨午夜，开始不能等于结束；默认 22:00–08:00 next day。
- 所有人都看得到，只有管理员能保存，其他人看到只读和 "Only the room admin can change these rules."。
- 保存后进入 Figma 33 `16:3460` 的 "Reminder settings saved" 页：显示新规则的摘要和 "Back to notifications"。新规则只对之后生成的提醒生效，已经排队的邮件不改时间。
- Figma 上方的 "One reminder is enough. No duplicate alerts for the same item…" 文案保留。

**通知中心**（`/rooms/:roomId/notifications`，Figma 23 `16:2417`）

- All 和 "Unread · N" 两个标签，分页加载，每页 20 条，按时间倒序。
- 每条通知显示图标（按类型分费用、维修、成员）、标题、正文、时间和未读圆点；已完成的待办显示 "Done"。
- 点击一条：标成已读，再跳到它的链接。
- "Mark all as read"：把当前房间的未读全部标成已读。之后在当前页显示一行提示，文案沿用 Figma 24 `16:2539` 的 "Unread badges cleared. Share confirmation, payment checks and repair reviews keep their own status."，不跳到单独页面。*（我的决定）*
- 没有通知时显示空状态 "You're all caught up."。
- 侧栏的 Notifications 和顶栏铃铛改为可用，显示当前房间的未读数，超过 99 显示 "99+"。原来的 "Coming in phase 3" 提示去掉。

**本地与测试环境**

- `docker-compose.yml` 新增两个服务：
  - `redis:7-alpine`，映射到宿主机 **6380**，避免和本机已有的 6379 冲突；
  - Mailpit，SMTP 端口 1025，网页端口 8025。
- `application-dev.yml.example` 增加 `spring.data.redis.*`、`spring.mail.*`、`tongshe.mail.from`、`tongshe.app.base-url` 的示例。真实的发件邮箱和授权码由用户自己填进 `application-dev.yml`，实现者不读也不改那个文件。
- 集成测试：Redis 用 Testcontainers（`redis:7-alpine`），邮件用进程内的 GreenMail，不需要额外镜像。
- README 写明怎么用 QQ 邮箱的 SMTP（`smtp.qq.com:465`，用授权码），以及怎么在 localhost:8025 查看本地发出的邮件。

### 4.3 第 3 块：月度报表与导出

**口径**（报表页和导出一致，也与账本一致）

- 费用按**发生日期**归月，日期按房间时区算。只统计**未作废**费用的**当前版本**份额。
- 第一期规定发生日期不能晚于今天，所以"本月截至今天"已经包含本月的全部费用，和账本的月度汇总一致。
- 份额状态：
  - 已结清 = `SETTLED` 或 `ADVANCED`；
  - 未结清 = `UNPAID` 或 `PENDING_VERIFY`；
  - 待确认 = `PENDING` 或 `DISPUTED`。
- 一笔费用的所有份额都已结清，这笔费用才算结清。

**报表页**（`/rooms/:roomId/reports`，Figma 25 `16:2613`）

- 默认显示本月，副标题是 "Period: Dec 1–14, 2026"，本月截至今天。标题旁有左右箭头切换月份，不能切到未来。过去的月份显示整月。
- 顶部三张卡片：
  - **Shared spending**：总额和 "N expenses this month"。
  - **My share**：我本月的应付，下面一行 "Settled ¥… · To pay ¥…"，有待核实的再加 "Awaiting verification ¥…"。替换 Figma 的 "Share per person"，因为我们支持自定义分摊。
  - **Settled expenses**：结清了几笔，共几笔。
- **Where the money goes**：
  - 按五个分类（Utilities、Internet、Supplies、Repairs、Other）显示横条和金额，按金额从高到低排，金额为 0 的分类不显示。
  - 去掉 "Shopping budgets are excluded from spending."。
- **Cumulative spending this month**：按天的累计折线。本月画到今天，过去的月份画满整月；右上角显示总额。
- **Member share summary**：
  - 本月有份额的人都列出，已退出的人标 "(left)"。
  - 列为 Member、Share due、Settled shares、Outstanding shares、Confirmation。Confirmation 显示 "N to confirm" 或 "All confirmed"。
  - 我自己那一行标 "(me)"。
- 某个月一笔费用都没有时，显示空状态 "No shared expenses in <Month> yet."，导出按钮仍然可用。
- 图表用 SVG 自己画，不引入图表库。*（我的决定：只有一张折线图和几根横条）*
- 所有有效成员都能看报表，也都能导出。

**导出**（`/rooms/:roomId/reports/export`，Figma 26 `16:2773`）

- 房间一项显示为只读并带锁图标。
- 开始和结束日期：默认本月 1 日到今天，结束不能早于开始，跨度最长 366 天，不能晚于今天。
- 三个勾选项：Expense details、Member shares、Repair summary，默认全选，至少选一个。
- 底部提示保留 Figma 的 "Excel (.xlsx) · Receipt filenames only; no permanent public links."。
- 点 "Generate & download Excel"：
  - 前端带登录头请求文件，拿到后触发浏览器下载。
  - 然后跳到 Figma 27 `16:2879` 的 "Your report is ready" 页，显示文件名、包含的内容和生成时间。按钮是 "Back to monthly reports"。

**xlsx 内容**（POI `XSSFWorkbook`）

| 工作表 | 何时包含 | 内容 |
|---|---|---|
| Summary | 总是 | 房间、时间段、生成时间；总额、笔数、已结清笔数；分类汇总；每人汇总（列同报表页） |
| Expenses | 勾选 Expense details | 编号、名称、分类、发生日期、总额、垫付人、登记人、分摊方式、状态（Active / Voided）、关联工单编号、凭证文件名、备注 |
| Purchase items | 勾选 Expense details 且范围内有明细 | 费用编号、费用名称、物品、数量、金额 |
| Member shares | 勾选 Member shares | 费用编号、费用名称、成员、份额、确认状态、付款状态、付款时间、核实时间 |
| Repairs | 勾选 Repair summary | 范围内报修的工单：编号、标题、位置、状态、报修人、报修时间、关闭时间、师傅、关联费用编号、关联费用合计 |

- 作废的费用出现在 Expenses 里，状态写 Voided，但不计入任何合计，也不出现在 Member shares 里。
- 金额是数字单元格，格式为 `¥#,##0.00`；日期是日期单元格。时间按房间时区。
- 表头加粗并冻结首行，列宽适中。
- 文件名：整月是 `602_Dec2026_ExpenseReport.xlsx`，其他范围是 `602_2026-12-01_2026-12-10_ExpenseReport.xlsx`。
- 同步生成，直接写进响应，服务器上不保存文件。
- 凭证只写文件名，不写链接。

### 4.4 第 4 块：实时更新（WebSocket）

- **依赖**：`spring-boot-starter-websocket`，用 Spring 的 `WebSocketHandler` 方式，不用 `@ServerEndpoint`。*（我的决定：能直接依赖注入，也好写测试）*
- **入场券**：
  - 前端先调 `POST /api/ws/ticket`，拿到一次性的入场券。
  - 入场券存在 Redis：`tongshe:ws-ticket:{ticket}` → userId，30 秒过期，用 `GETDEL` 取，用过即作废。
  - 再连接 `/api/ws?ticket=…&roomId=…`。
  - 连接时校验入场券有效、该用户是这个房间的有效成员，否则拒绝连接。
  - JWT 不会出现在网址里。
- **推送内容只说"变了"**，不带业务数据：

  ```json
  {"type": "changed", "topic": "expense", "id": 123}
  ```

  `topic` 有以下几种，第 3 块之后报表也跟着 `expense` 刷新：
  - `expense`：费用、份额、付款；
  - `repair`；
  - `members`：成员和角色；
  - `room`：提醒设置；
  - `notifications`：只推给接收人本人。
- **推给谁**：只推给这个房间里在线的连接，发起操作的人自己的其他标签页也会收到。`notifications` 只推给接收人。其他房间的连接收不到。
- **时机**：业务事务提交之后才推，用 `@TransactionalEventListener(phase = AFTER_COMMIT)`。
- **前端**：
  - 按 `topic` 让 TanStack Query 的对应缓存失效并重新拉取，例如 `['room', roomId, 'expenses']`、`['room', roomId, 'expense', id]`、概览、汇总、采购、报表。
  - 连接正常时关掉 60 秒轮询；断开时恢复轮询，并按 1、2、4…30 秒退避重连。
  - 切换房间时重新连接。
  - 顶栏同步状态的规则不变。
- **心跳**：每 30 秒一次，超时就断开重连。
- **退出或被移除**：服务器立刻关闭这个用户在该房间的连接，关闭码 4403。前端随后的请求得到 403，显示"无房间权限"状态卡。
- **密码被重置或修改**（`token_version` 变化）：服务器关闭这个用户的所有连接，关闭码 4401。前端的下一个请求得到 401，跳到登录页。
- **不冲掉表单**：
  - 缓存失效只刷新列表和详情。编辑中的表单不能因为重新拉取而被重置。
  - 实现时要逐个检查费用编辑、付款、报修、说明等表单，不能在数据变化时调用 `reset`。
  - 正在改的内容被别人改了，沿用现有的版本检查，提交时返回 409，显示"内容已更新"。
- **只考虑单台服务器**，连接按房间记在内存里。
- **Redis 不可用时**拿不到入场券，前端保持 60 秒轮询，不报错。

**一并修复的遗留问题**：工单详情页遇到 409 时会清空补充说明输入框，"View latest" 刷新失败时也没有任何提示。实时更新让这两种情况更常见，本块一起修。

### 4.5 第 5 块：手机端

- **断点**：宽度小于 768 px 用手机布局；768 px 及以上保持电脑布局，在 768–1279 px 之间内容区的多列要能折行，不出现横向滚动。
- **整体结构**（Figma 34–43）：
  - **顶栏**：左边是 "Tongshe · 602"，右边是带未读数的铃铛，进通知中心。
  - **底部四个标签**：
    - **Home**：手机版概览。
    - **Expense**：账本。
    - **Repairs**：维修看板。
    - **Profile**：Figma 42 "My room"，内容包括：
      - 房间卡片、室友列表，以及管理员的 "⋯" 菜单；
      - Shared purchases、Monthly reports、Notifications、Account 的入口；
      - 切换房间、退出登录。
  - 当前页面属于哪个标签，那个标签就高亮。例如采购页属于 Profile，费用详情属于 Expense。
- **Home**（Figma 34 `16:3535`）：
  - "Good morning/afternoon/evening, <名字>"，按房间时区；
  - 一句待办摘要，例如 "You have 2 expense shares to confirm."；
  - "<Month> · My share" 卡片：应付、Settled、To pay；
  - "Needs your attention"：待确认、待核实、待验收的卡片；
  - 底部 "<公寓> · <楼栋, 房号> members only"。
- **有手机稿的页面照稿做**：
  - 确认份额 35 `16:3583`、确认成功 36 `16:3642`；
  - 维修进度 37 `16:3701`、验收 38 `16:3751`、验收完成 39 `16:3803`；
  - 登记付款 40 `16:3838`、付款待核实 41 `16:3893`；
  - 我的房间 42 `16:3928`；
  - 查看凭证 43 `16:3977`。
- **其余页面按同一风格适配**：
  - 表单改成单列，主按钮固定在屏幕底部，不被键盘和底部标签栏挡住。
  - 宽表格改成卡片列表：账本、报表成员汇总、采购列表、已关闭工单。
  - 维修看板的四列改成上下排列的分组，修掉之前固定 `grid-cols-2` 的问题。
  - 报表页的卡片单列堆叠，折线图随宽度缩放。
  - 弹窗占满宽度，内容过长时可滚动，关闭按钮始终可见。
  - 按钮和可点区域至少 44 px 高。
- 手机布局不显示侧栏和页脚。
- 手机上的状态卡（无权限、登录过期、内容已更新等）沿用现有文案，只调整版式。

### 4.6 页面与画板

| 路由 | 画板（英文页节点） | 块 |
|---|---|---|
| `/rooms/:roomId/members` | 28 members `16:2954` | 1 |
| `/rooms/:roomId/account` | 无，按现有风格 | 1、2 |
| `/change-password`（强制改密码，房间外） | 无，按登录页版式 | 1 |
| `/rooms/:roomId/notifications` | 23 notifications `16:2417`、24 notification-read `16:2539`（只用文案） | 2 |
| `/rooms/:roomId/notifications/saved` | 33 reminder-saved `16:3460` | 2 |
| `/rooms/:roomId/reports` | 25 reports `16:2613` | 3 |
| `/rooms/:roomId/reports/export` | 26 report-export `16:2773` | 3 |
| `/rooms/:roomId/reports/export/ready` | 27 export-ready `16:2879` | 3 |
| 所有页面的手机布局 | 34–43（见 §4.5） | 5 |

实现时用 Figma MCP 的 `get_design_context` 和 `get_screenshot` 逐个对照，文件 `EHdHz2iu5xS9CcqL4pG1UL`，英文页 `16:176`。

### 4.7 接口（概要，路径与形状由实现者细化）

**第 1 块**

- `GET /api/rooms/{roomId}/members/{userId}/blockers`：卡住退出的费用列表，为空表示可以走。
- `POST /api/rooms/{roomId}/leave`：本人退出。
- `POST /api/rooms/{roomId}/members/{userId}/remove`：管理员移除。
- `POST /api/rooms/{roomId}/members/{userId}/make-admin`：转让管理员。
- `POST /api/rooms/{roomId}/members/{userId}/reset-password`：返回 `{temporaryPassword}`。
- `PUT /api/me/password`：`{currentPassword?, newPassword}`。强制改密码时不需要 `currentPassword`。返回新 token。
- `GET /api/me` 和登录响应加 `mustChangePassword`。

**第 2 块**

- `GET /api/rooms/{roomId}/notifications?filter=all|unread&page=`
- `GET /api/rooms/{roomId}/notifications/unread-count`
- `POST /api/rooms/{roomId}/notifications/{id}/read`
- `POST /api/rooms/{roomId}/notifications/read-all`
- `GET` / `PUT /api/rooms/{roomId}/reminder-settings`：PUT 只有管理员能调。
- `POST /api/me/email/code`：`{email}`，发验证码。
- `POST /api/me/email/verify`：`{code}`。
- `DELETE /api/me/email`
- `GET /api/me` 加 `email`。

**第 3 块**

- `GET /api/rooms/{roomId}/reports/monthly?month=2026-12`
- `GET /api/rooms/{roomId}/reports/export?from=&to=&sections=EXPENSES,SHARES,REPAIRS`：返回 xlsx，`Content-Disposition` 带文件名。

**第 4 块**

- `POST /api/ws/ticket`
- WebSocket `/api/ws?ticket=&roomId=`。Vite 开发代理要打开 `ws: true`。

### 4.8 测试

**第 1 块**

- **单元测试**：结清判断的三条规则，每条都要覆盖"卡住"和"放行"两种情况；临时密码生成器（长度、字符集、符合密码规则）。
- **集成测试**：
  - 有欠款、被欠款、有待核实付款、登记的费用没结清时，退出和移除都返回 409，并带上卡住的列表；结清后放行。
  - 管理员不能退出，也不能移除自己；普通成员调移除和转让返回 403。
  - 退出后访问房间接口返回 403；重新加入后不承担他不在期间的费用。
  - 退出和"新建一笔包含他的费用"并发时，只有一个成功，不会出现已退出的人出现在新费用里。
  - 重置密码后，旧 token 返回 401；用临时密码登录后，除了 `/me` 和改密码，其他接口都返回 403；设好新密码后恢复正常。
  - 自己改密码：当前密码错误时被拒绝；改完后旧 token 失效，新 token 有效。
  - 报修人通过真实流程退出后，管理员可以验收。
- **前端**：成员页按角色显示的菜单；卡住时的弹窗和链接；临时密码只显示一次；强制改密码页的跳转；明细求和后的 `sameReconfirmFields`。

**第 2 块**

- **单元测试**：免打扰顺延（包括跨午夜、房间时区）；提醒时间落在免打扰里时被拒绝；接收人规则表的每一行。
- **集成测试**（Testcontainers Redis，GreenMail）：
  - 每类事件生成正确的通知和接收人，不通知操作人自己。
  - 同一个 `todo_key` 只留一条待办；处理后 `done_at` 被写上。
  - 业务事务回滚时，不留下通知和邮件队列行。
  - 免打扰时段内产生的待办邮件，在免打扰结束后才发出。
  - 间隔内同一件事只发一封：即时邮件之后紧接着的每日汇总不再列它，间隔过后才再列。
  - 已经处理的待办，邮件标为 `SKIPPED`。
  - 已确认未付的份额进每日汇总，但不发即时邮件、不生成通知；付款登记后就不再出现。
  - 每日汇总一天只生成一次。
  - 发送失败会重试，第 5 次失败标 `FAILED`；Redis 不可用时邮件保持 `PENDING`，业务接口照常成功。
  - 验证码：错误 5 次失效；10 分钟过期；60 秒内重发被拒绝；没验证过的邮箱不会收到通知邮件。
  - 访问其他房间的通知返回 403；标记已读只能标自己的。
- **前端**：未读数和标签切换；点击后标已读并跳转；全部已读后的提示；非管理员看到只读的提醒设置；邮箱验证流程。

**第 3 块**

- **集成测试**：
  - 月度报表的每个数字与账本的 `summary` 同口径一致。
  - 作废的费用不计入合计；已退出成员出现在成员汇总里。
  - 生成的 xlsx 用 POI 读回来，检查工作表、表头、行数、数字和日期单元格、合计。
  - 只勾选部分内容时，只出现对应的工作表。
  - 日期范围校验；不包含其他房间的数据；文件名规则。
- **前端**：月份切换、不能切到未来；空状态；导出表单的校验；下载后跳到完成页。

**第 4 块**

- **集成测试**：
  - 没有入场券、入场券过期、重复使用入场券、不是房间成员时，连接都被拒绝。
  - 事务提交后才推送；回滚时不推送。
  - 其他房间的连接收不到推送。
  - 退出或被移除后连接被关闭；改密码后连接被关闭。
- **前端**：收到推送后对应缓存失效；断线时恢复轮询，重连后停止轮询；表单编辑中收到推送不被重置。

**第 5 块**

- **前端**：在手机宽度下渲染底部标签栏、Profile 页的入口、表格变卡片。
- **端到端**：`walkthrough.mjs` 增加手机尺寸（390×844）跑一遍：
  - 确认份额 → 登记付款 → 收款人核实；
  - 报修 → 推进 → 验收；
  - 登记一笔带明细的费用。

  每一步都检查主按钮在视口内且可点击。

**端到端（每块都要更新）**：从第 2 块起，walkthrough 需要 docker-compose 里的 Redis 和 Mailpit 一起运行，README 写明。第 4 块要验证实时更新，所以不能在没有 Redis 的情况下跑。

各块要增加的流程：
- 第 1 块：邀请第二个人 → 有欠款时退出被拦 → 结清 → 退出 → 重置另一人的密码 → 强制改密码。
- 第 2 块：在 Mailpit 里收到待办邮件和每日汇总。walkthrough 可以通过配置把汇总时间设成"现在"。
- 第 3 块：打开报表 → 导出 → 校验下载的文件。
- 第 4 块：两个浏览器上下文，一边操作，另一边几秒内看到变化。

### 4.9 Redis 在本期的用途（汇总）

| 用途 | key | 过期时间 | Redis 不可用时 |
|---|---|---|---|
| 同一件事的提醒去重 | `tongshe:remind:{userId}:{todoKey}` | 房间设置的间隔 | 邮件延后，不重复发 |
| 邮箱验证码 | `tongshe:email-code:{userId}` | 10 分钟 | 无法验证邮箱，提示稍后再试 |
| 验证码发送冷却 | `tongshe:email-code-cooldown:{userId}` | 60 秒 | 同上 |
| WebSocket 入场券 | `tongshe:ws-ticket:{ticket}` | 30 秒 | 退回轮询 |

记账、确认、付款、核实、报修、成员管理的接口都不读写 Redis。

### 4.10 一并处理的遗留问题

- 第 1 块：采购明细求和后金额不更新的问题（见 §4.1）；报修人已退出的流程用真实数据测试。
- 第 4 块：工单详情页遇到 409 时会清空补充说明；"View latest" 刷新失败时没有提示。
- 第 5 块：看板和采购页固定 `grid-cols-2`。

继续搁置以下几项：

- 同一个 key 在首个请求未完成时重试，会得到 409 而不是重放结果。
- 提交前删掉的照片没有清理存储。
- `board_doneCappedAt20` 测试较慢；部分前端测试在 CPU 繁忙时会超时。

## 5. 留给实现者决定的事

- 接口的具体路径、请求和响应字段名（§4.7 只是方向）。
- 通知标题和正文的具体英文措辞，语气与 Figma 23 一致。Figma 之外的新文案按现有页面的语气写。
- 通知如何在业务代码里生成：直接调用，还是发布 Spring 事件在同一事务里监听。要求只有一条：和业务修改在同一事务里。
- 发送队列和每日汇总是一个定时任务还是两个。
- 前端组件和目录组织，沿用 `web/src/features/<feature>/` 的结构。
- 迁移文件名，例如 `V3__member_management.sql`。
- 手机端在 768–1279 px 之间的具体折行方式。

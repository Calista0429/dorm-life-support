# 同舍 · 第二期设计：共同采购 + 维修工单

日期：2026-12-13 状态：待审批

## 1. 意图

第一期（基础、登录加入、概览、费用账本）已完成，并已推送到 `main`。第二期加入宿舍生活的另外两件事：

- **共同采购**：有人买了东西，大家分摊。
- **报修**：哪里坏了、修到哪一步，室友都知道。

背景与第一期相同（见 `2026-12-11-tongshe-phase1-design.md` §1）：

- 作品集项目，同时由用户和室友真实使用，记的是真钱。
- 付款在微信里完成，平台只记录和核实。
- 界面只做英文。
- 不谈部署。

**数据库按第一性原理设计（用户要求）**：先问系统必须记住哪些事实，再决定表。不是照着 Figma 的页面流程一页一张表。

- **采购**：要记住的是买了什么、多少钱、谁买的、每人该出多少、谁付了。前五项第一期的 `expense` / `expense_share` / `payment` 已经记录，只缺一张物品明细。
- **报修**：要记住的是报修单本身、照片、当前进度，以及每一步是谁在什么时候推进的。这些都是新事实。

第三期（另行设计）：通知中心与提醒（含 Spring Task + Redis 的重复提醒抑制）、月度报表与 POI Excel 导出、成员管理、手机端、WebSocket 实时同步。

## 2. 目标、非目标、反目标

**目标**

- 登记费用时可以附物品明细。"共同采购"页列出所有带明细的费用。
- 报修工单的完整流程：
  - 提交，附照片。
  - 状态推进：已受理 → 维修中 → 待验收。
  - 验收通过，或退回维修中。
  - 维修费关联到工单。
- 进度时间线可以追溯：每一步是谁、在什么时候操作的。
- 概览页接入报修相关的待办和动态。导航里"共同采购""维修进度"开放。
- 第一期遗留的小问题一并处理（见 §4.9）。

**非目标（本期不做）**

- **购买前的需求清单**：Figma 16 `purchase-plan`，以及 15 中"收集中"的清单。用户确认平时不会先在群里收集需求再派人去买。
- **维修人员账号**：维修师傅只记姓名和电话，不登录（用户选择方案 B）。
- **报修的其他字段**：问题类型、希望上门时间、紧急程度/优先级、预计完成时间。这些不是核心事实，以后要加只是加几列。
- **报修单的修改与删除**：不能改报修内容，也不能删照片。写错了用"补充说明"更正，或撤回后重新提交（见 §4.3）。
- **第三期内容**：通知、提醒（包括报修页"进度通知"开关）、报表、手机端、WebSocket，以及任何对 Redis 的依赖。

**反目标（做了就算失败）**

- 同一笔采购的钱记了两处（比如采购表一个价格、费用表另一个价格），或者明细之和 ≠ 费用总额。
- 连点或重试导致重复的工单，或重复的维修费。
- 报修人和管理员以外的人能验收或退回工单。
- 状态可以跳步、倒退（退回维修中除外），或者两个人同时推进时一个被另一个静默覆盖。
- 进度记录可以被改写或删除。
- 访问到别的房间的工单、照片或明细。
- 照片以永久公开 URL 暴露，或者数据库里存的是会过期的链接。

## 3. 方案取舍（已与用户确认）

**采购怎么存**

| 方案 | 取舍 | 结论 |
|---|---|---|
| 单独的采购表：自带价格、采购人、状态，买完再生成一笔关联费用（Figma 的 `P-` 编号） | 同一笔钱记在采购表和费用表两处，迟早对不上；还要维护"采购状态"和"付款状态"两套进度 | 不采用 |
| **采购就是一笔费用，再加物品明细表 `expense_item`** | 钱只有一个来源；分摊、确认、付款、核实、作废全部复用第一期；采购进度从分摊状态算出，不单独存 | **采用** |

**购买前清单**：用户确认不需要，本期不做（见 §2）。

**维修师傅**

| 方案 | 结论 |
|---|---|
| A：维修人员角色和账号，只能看分配给自己的工单 | 不采用 |
| **B：师傅没有账号**，工单上记姓名和电话（纯文字），由室友代为记录进度 | **采用（用户选择）** |

**进度存不存**

- **采购**：进度不存，从分摊算出，例如 `2/4 settled`。另存一个状态字段会和实际付款情况对不上。
- **报修**：状态必须存，因为维修是一步步推进的流程，没法从别的数据推出来。"谁在什么时候把它推到哪一步"本身也是事实，单独存一张进度记录表。

**图片引用**：存 S3 的 object key，放在第一期已有的 `attachment` 表里，不存 URL。存储桶是私有的，查看时由后端签发 10 分钟有效的链接。存 URL 只有两种结果：要么过期打不开，要么只能把文件公开。

**维修费怎么关联**：在 `expense` 上加一个可空的 `repair_id`。

- 一张工单可以有多笔费用，比如材料费和人工费分开记。
- 连点不会重复记账，第一期创建费用时的 `Idempotency-Key` 已经保证了这一点。
- 不另建关联表，也不在工单上存费用 id。

## 4. 已决定的做法

### 4.1 数据模型（Flyway `V2`）

```sql
-- 物品明细：只描述"买了什么"，钱以 expense.total_amount 为准
expense_item
  id            BIGINT PK
  expense_id    BIGINT NOT NULL            -- INDEX
  name          VARCHAR(40) NOT NULL       -- Dish soap
  quantity      VARCHAR(20) NULL           -- "2 bottles"，自由文字
  amount        DECIMAL(10,2) NOT NULL     -- 这一行实付
  -- 显示顺序按 id

repair_ticket
  id              BIGINT PK
  room_id         BIGINT NOT NULL
  code            VARCHAR(16) NOT NULL     -- R-202612-003；UNIQUE(room_id, code)
  title           VARCHAR(40) NOT NULL
  location        VARCHAR(40) NOT NULL
  description     VARCHAR(500) NOT NULL
  status          VARCHAR(12) NOT NULL     -- 见 §4.3；INDEX(room_id, status)
  reporter_id     BIGINT NOT NULL
  assignee_name   VARCHAR(20) NULL         -- 师傅，纯文字
  assignee_phone  VARCHAR(20) NULL
  created_at, updated_at DATETIME NOT NULL
  closed_at       DATETIME NULL            -- 进入 DONE 或 CANCELLED 时写入

repair_photo
  id, repair_id, attachment_id, created_at  -- UNIQUE(repair_id, attachment_id)；INDEX(repair_id)；显示顺序按 id

repair_update                               -- 详情页时间线；只增不改
  id, room_id, repair_id, actor_id
  from_status   VARCHAR(12) NULL           -- 只写说明、不改状态时，两项都为空
  to_status     VARCHAR(12) NULL           -- 提交报修：from 为空，to = SUBMITTED
  note          VARCHAR(200) NULL
  created_at
  -- INDEX(repair_id)；INDEX(room_id, created_at)，供概览动态使用

ALTER TABLE expense ADD repair_id BIGINT NULL;   -- INDEX(repair_id)

-- 第一期遗留的索引
payment(expense_id)、payment(share_id)、expense_event(expense_id)
```

- 沿用第一期的约定：时间存 UTC，不建外键，用 `room_id` 或上级记录限定访问范围。
- `repair_update.room_id` 是冗余列，让概览页的动态查询不必再关联工单表。*（我的决定）*

### 4.2 共同采购（费用 + 物品明细）

**规则**

- **明细可选**：一笔费用有 0 到 20 行明细。*（上限是我的决定）*
- **每行字段**：
  - 名称：必填，最多 40 字。
  - 数量：可选，最多 20 字，自由文字。
  - 金额：与费用金额的规则相同，> 0、最多两位小数、≤ 999,999.99。
- **有明细时，各行金额之和必须等于 `total_amount`**。前端在有明细时把总额改为自动求和、只读；后端在同一事务内校验，不相等就返回字段级错误。
- 没有"单价"一列：数量是自由文字，单价算不出来。Figma 17 的 Unit price 列去掉。

**修改与已有规则的关系**

- 明细随费用一起提交（创建和修改接口都加 `items` 数组），修改时整组替换。
- 明细改动导致总额变化时，**按第一期"修改金额"的规则处理**：
  - 触发重新确认。
  - 已有有效付款记录时禁止修改。
- 总额不变时，改名称、数量，或在行之间挪金额，都不触发重新确认，已付款后也可以改，等同于改备注。
- 修改事件记录明细的旧值和新值，沿用第一期"修改事件带旧值"的做法。
- 作废的费用不出现在采购页。"复制为新费用"时连明细一起复制。

**"共同采购"页**（`/rooms/:roomId/purchases`，改编自 Figma 15 `purchases`）

- 列出本房间**未作废、且至少有一行明细**的费用，按发生日期倒序，分页。
- 每张卡片显示：
  - 名称；
  - 采购人 · 日期（采购人就是垫付人 `payer_id`，不是登记人）；
  - 前 3 行明细及其金额；
  - "N items purchased · Total paid ¥…"；
  - 费用编号 · 结清情况（如 `2/4 settled`，全部结清时显示 `All settled`）；
  - 跳转该费用详情的链接。
- 页面主按钮 "Record a purchase"：打开登记费用表单，明细区展开，分类默认 Supplies。
- Figma 15 里与"收集中清单"有关的文案和统计（New shopping list、Collecting、Budget 等）全部去掉。新文案由实现者按原语气写。

**费用详情页**

- 有明细时，增加 "Purchase breakdown" 面板，版式取自 Figma 17 `purchase-detail`。
  - 列：Item / Qty / Paid，底部一行 Total paid。
  - 不单独做采购详情页，采购卡片直接进入费用详情。*（我的决定：同一笔钱只有一个详情页）*

**登记费用表单**

- 在分摊预览之前加一个 "Items (optional)" 区，可增删行。
- 有明细时总额输入框显示求和结果，不可手填。删光明细后恢复手填。

### 4.3 维修工单

**状态机**（线性推进，不能跳步）

```
SUBMITTED 已提交 → ACCEPTED 已受理 → IN_PROGRESS 维修中 → REVIEW 待验收 → DONE 已完成
                                                ↑______ 退回 ______|
任何未关闭状态 → CANCELLED 已撤回
```

**谁能做什么**（后端逐条鉴权，前端只是隐藏按钮）

| 操作 | 谁 | 条件 |
|---|---|---|
| 提交报修 | 任意有效成员 | 需要 `Idempotency-Key` |
| 标记已受理 / 开始维修 / 维修完成待验收 | 任意有效成员（代师傅记录） | 只能从当前状态推进到下一步；可附说明 |
| 验收通过（REVIEW → DONE） | 报修人或管理员 | — |
| 退回维修（REVIEW → IN_PROGRESS） | 报修人或管理员 | 必须填写理由 |
| 撤回（→ CANCELLED） | 报修人或管理员 | 工单未关闭；必须填写理由；**已有未作废的维修费时不能撤回**，按钮旁提示先作废费用 *（撤回是我的补充：误报的工单否则会一直停在看板上，对应第一期的"作废"。已经花了钱的工单不算误报，挡住撤回能避免欠款挂在一张已关闭的工单上）* |
| 补充说明（只写说明，不改状态） | 任意有效成员 | 工单未关闭；需要 `Idempotency-Key` |
| 设置或修改师傅的姓名和电话 | 任意有效成员 | 工单未关闭；不进时间线 *（我的决定）* |
| 追加照片 | 任意有效成员 | 工单未关闭，总数 ≤ 6 |
| 登记维修费 | 任意有效成员 | 工单不是 CANCELLED（DONE 可以，维修费常在修完后才知道） |

- "未关闭"指状态不是 DONE 或 CANCELLED。关闭的工单只读。
- 报修人退出房间后，他的工单由管理员验收。

**并发**

- 状态变更请求带上期望的当前状态 `expectedStatus`。后端用条件更新：`UPDATE … WHERE id=? AND room_id=? AND status=?`。
  - 影响 0 行时返回 409，前端显示 "This ticket was just updated" 状态卡和 "View latest" 按钮。
  - 状态变更本身因此是幂等的，不需要 `Idempotency-Key`。
- 状态更新和写入 `repair_update` 在同一事务里完成。
- 追加照片时先对工单行加锁（`SELECT … FOR UPDATE`），再检查数量上限。

**编号**：`R-YYYYMM-NNN`，按房间、按创建月份（房间时区）递增。在房间行锁下取当月最大序号加一，与 `ExpenseCodeGenerator` 的做法相同（`Locale.ROOT` 格式化）。是否抽成通用生成器由实现者决定。

**照片**

- 复用第一期的上传接口和 `attachment` 表。
- 报修照片只接受 JPG、PNG（PDF 拒绝），每张 ≤ 10 MB，每张工单最多 6 张。
- 附件必须属于本房间，同一请求内不能重复。
- 查看沿用 `GET /attachments/{id}/url`，返回 10 分钟签名链接。房间内所有成员都能看。

**字段长度**：

- 标题：必填，40 字以内。
- 位置：必填，40 字以内。
- 描述：必填，500 字以内。
- 说明、理由：200 字以内。
- 师傅姓名：20 字以内。
- 电话：20 个字符以内，只做长度校验。

### 4.4 维修费

- 工单详情页 "Record repair cost" 打开登记费用表单，预填以下内容，其余规则与普通费用完全相同：
  - 名称 = 工单标题；
  - 分类 = Repairs；
  - 带上 `repairId`。表单上方显示 "Linked repair R-… · 标题"。
- 后端校验 `repairId` 属于本房间，且工单不是 CANCELLED。`repair_id` 只在创建时写入，修改费用时不能改。
- 维修费记错时，按第一期的方式作废后"复制为新费用"。**复制时保留 `repairId`**，否则改正后的费用再也挂不回工单。如果工单在此期间已被撤回，复制出的表单不带关联，并在表单上方提示 "The linked repair was withdrawn, so this copy won't be linked." *（我的决定）*
- 工单详情的 "Linked expenses" 列出所有未作废的关联费用：编号、总额、结清情况，可以点进去。没有时显示 None 和 "Record and confirm repair costs separately."。
- 费用详情页显示 "Linked repair R-… · 标题" 链接（Figma 12、30、31、32 的维修费页面就是普通费用页加这一行）。

### 4.5 页面与画板

| 路由 | 画板（英文页节点） | 说明 |
|---|---|---|
| `/rooms/:roomId/purchases` | 15 purchases `16:1490` | 见 §4.2；只保留"已完成"一类卡片 |
| 费用详情 | 17 purchase-detail `16:1709` | 只借用明细面板的版式，加在费用详情页里 |
| `/rooms/:roomId/repairs` | 18 repairs `16:1823` | 看板 |
| `/rooms/:roomId/repairs/new` | 21 repair-new `16:2232` | 提交报修 |
| `/rooms/:roomId/repairs/:id` | 19 repair-detail `16:1958`、20 repair-accept `16:2095` | 工单详情 |
| `/rooms/:roomId/repairs/:id/done` | 22 repair-done `16:2342` | 验收通过后的完成页 |
| 费用详情 / 付款页 | 12 `16:1180`、30 `16:3150`、31 `16:3282`、32 `16:3384` | 维修费；第一期页面加 "Linked repair" 一行 |

**看板（18）**

- 四列，每列显示数量：
  - Submitted：SUBMITTED；
  - In progress：ACCEPTED 和 IN_PROGRESS，卡片上用状态标签区分；
  - Review due：REVIEW；
  - Done：最近关闭的 20 张 DONE。
- 卡片显示状态标签、标题、最近时间和人（如 "Today 08:20 · Reported by Lin Xiao"），以及 "Room 602 · All members can view"。
- 看板下方的 "View closed tickets" 打开已关闭列表（DONE 和 CANCELLED，分页），撤回的工单只在这里出现。*（我的决定）*
- 顶部的同步横幅沿用第一期的同步状态（60 秒轮询、窗口聚焦时刷新）。
- Figma 右下角的"最新一条进度"卡片：显示房间内最近一条带说明的进度，没有时隐藏。

**工单详情（19 / 20）**

- 头部：标题、"Ticket R-… · 公寓 · 楼栋, 房号"。
- 状态横幅：例如有师傅时显示 "Wang is working on it"，没有时显示通用文案。
- 五步进度条。
- 时间线 "Progress updates"：每条显示时间、操作描述和说明。
  - 动作人显示为记录人，例如 "Repair started · recorded by Zhou Yu"。Figma 里以师傅为主语的写法要改，因为师傅不登录。
- 时间线下方：
  - 补充说明输入框；
  - 当前状态对应的推进按钮：Mark accepted / Mark started / Mark work done；
  - REVIEW 状态下，报修人和管理员看到 "Accept repair" 和 "Still an issue · Reopen"（理由弹窗），其他人看到 "Waiting for <报修人> to review"。
- 右侧：
  - Site record：照片缩略图，可追加照片；
  - Ticket details：Location、Reported by、Assigned to（可编辑姓名和电话）、Linked expenses 和 "Record repair cost"；
  - 报修人和管理员可见的 "Withdraw"（理由弹窗）。
- Figma 中的 Priority 一行、"Due today by 18:00" 等预计时间文案去掉。

**提交报修（21）**

- 字段：Issue title*、Location*、Description*、Photos（≤ 6）。
- 以下 Figma 内容去掉：Issue type、Preferred visit time、Urgency、Progress notifications，以及 "Technicians can only view assigned tickets."。
- 保留 "Visible to all Room 602 members" 和紧急情况提示语。
- 上传失败时保留已填写的内容（第一期规则）。

**通用状态**：沿用第一期的状态卡，即无房间权限、登录过期、提交没有完成、内容已更新（409）。另外加两个空状态：

- 没有工单："No repairs yet"。
- 没有采购："No purchases yet"，并附 "Record a purchase" 按钮。

### 4.6 概览页与导航

- **导航**：
  - "Shared purchases""Repairs" 改为可用。
  - "Notifications" 的禁用提示改成 "Coming in phase 3"。现在误写成 phase 2。
- **"Start with today's tasks"**，按顺序追加两类，总数上限 4 不变：
  - 我是报修人、状态为 REVIEW 的工单："<标题> ready for review"。报修人已退出房间时，这条待办改给管理员。
  - 我报修的其他未关闭工单：例如 "<标题> repair in progress" 加 "View latest progress"，与 Figma 6 一致。
- **"Roommate activity"**：合并 `expense_event` 和 `repair_update`，按时间倒序取最近若干条。
  - 报修进度显示为 "Repair progress updated" 加说明。
  - 带明细的费用登记显示为 "<姓名> recorded a purchase"。
  - 具体措辞由实现者按 Figma 语气定。

### 4.7 接口（概要，路径与形状由实现者细化）

全部挂在 `/api/rooms/{roomId}/…` 下，沿用房间成员拦截器。

- 费用：创建和修改的请求体加 `items[]`（可选），创建再加 `repairId`（可选）。详情返回 `items` 和 `repair`（id、code、title、status）。
- `GET /purchases?page=`：带明细的费用列表。
- `GET /repairs`：看板数据，即未关闭的工单加最近 20 张 DONE。`GET /repairs?closed=true&page=`：已关闭列表。
- `POST /repairs`：提交报修（需 `Idempotency-Key`），请求体含照片附件 id 列表。
- `GET /repairs/{id}`：详情，含照片、时间线、关联费用，以及当前用户可执行的操作（沿用第一期 `PermissionsVO` 的思路）。
- `POST /repairs/{id}/status`：`{expectedStatus, toStatus, note}`，用于推进、验收、退回和撤回。
- `POST /repairs/{id}/notes`：补充说明（需 `Idempotency-Key`）。
- `PUT /repairs/{id}/assignee`：设置师傅的姓名和电话。
- `POST /repairs/{id}/photos`：`{attachmentId}`。

### 4.8 测试

**后端**

- **纯单元测试（TDD）**：
  - 状态机：每个"状态 × 目标"组合，合法的放行，其余拒绝；
  - 权限矩阵：报修人、管理员、普通成员、已退出成员；
  - 明细求和校验；
  - 工单编号。
- **集成测试（Testcontainers MySQL）**，逐条覆盖 §2 的反目标：
  - 明细之和不等于总额时被拒绝；
  - 已付款后改明细金额被拒绝，改名称可以；
  - 同一个 `Idempotency-Key` 提交两次，只产生一张工单或一笔维修费；
  - 非报修人、非管理员验收或退回，返回 403；
  - 跳步被拒绝；
  - 两个人同时推进，一个成功，另一个返回 409；
  - 第 7 张照片被拒绝；
  - 访问其他房间的工单、关联其他房间的工单都被拒绝；
  - 时间线只增不改；
  - 概览动态包含两类事件。

**前端（Vitest + msw）**

- 明细区：自动求和、删光后恢复手填；
- 看板分列；
- 详情页按角色和状态显示的按钮；
- 409 状态卡；
- 照片数量上限；
- 维修费表单的预填。

**端到端**：扩展 `web/scripts/walkthrough.mjs`，加两条流程：

- 带明细的采购：登记 → 采购页可见 → 详情明细。
- 报修全流程：提交 → 受理 → 开始 → 完成 → 退回 → 再完成 → 验收 → 登记维修费 → 费用页显示关联工单。

### 4.9 一并处理的第一期遗留问题 *（我的决定）*

- `V2` 中补三个索引（见 §4.1）。
- `expenseUpdated` 状态卡的文案改准确：只改了名称或日期时，不再说 "amount or members changed"。
- 每行 "View receipt" 链接的 aria-label 加上成员名。
- "Password is too long" 改成与其他校验文案一致的写法。
- 侧栏在 `/rooms/:id/attachments/:id` 上高亮 "Expenses"。
- 已全部结清的费用，其 CREATED 事件不再显示 "Please confirm your share"。
- walkthrough 的交叉核对改成同口径比较，不再依赖测试数据落在同一个月。
- README 的初始化一节写明账号和密码的长度限制（账号 3–32 位字母数字；密码 8–64 个字符，且不超过 72 个 UTF-8 字节）。

继续搁置一项：同一个 key 在首个请求未完成时重试，会得到 409 而不是重放结果。这对金额是安全的，修复需要单独设计"等待进行中的请求"，留到以后。

## 5. 留给实现者决定的事

- 接口的具体路径、请求和响应字段名（§4.7 只是方向）。
- 是否把编号生成抽成费用和工单共用的组件。
- 看板和详情接口是否直接返回照片的签名链接，还是由前端逐张调用已有接口。
- Figma 之外新文案的英文措辞（语气与现有页面一致）。
- 前端组件和目录组织（沿用 `web/src/features/<feature>/` 的结构）。
- 迁移文件名（例如 `V2__purchases_and_repairs.sql`）。

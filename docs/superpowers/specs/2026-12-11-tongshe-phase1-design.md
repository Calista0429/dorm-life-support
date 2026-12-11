# 同舍 · 第一期设计：基础改造 + 登录加入 + 宿舍概览 + 费用账本

日期：2026-12-11 状态：待审批

## 1. 意图

把 `sky-take-out` 外卖项目重构为“同舍（Tongshe）· 宿舍生活支持系统”，按 Figma 设计开发。

- Figma 文件 `EHdHz2iu5xS9CcqL4pG1UL`。
- **界面只做英文**（用户决定），以英文页 `16:176` 为准，桌面区 node 为 `16:319`。
- 中文页（桌面区 `8:123`）和本地交付包 `docs/design/dorm-life/` 只用于理解规则。`docs/design/dorm-life/english/translations.tsv` 是文案的辅助来源。
- 不引入 i18n 框架，英文文案直接写在组件里。

- **为什么做**：作品集项目，同时是用户自己和室友**真实在用**的记账工具。记的是真钱，所以金额规则要严格。
- **谁在用**：一间宿舍的几位室友（示例为 4 人）。没有访客、没有演示模式。
- **付款不在平台内发生**：室友在微信群里转账，平台只记录“我已付款”，由收款人核实后才算结清。

全系统分三期，本文只覆盖第一期：

1. **第一期（本文）**：工程重构；登录、首次初始化、邀请码加入（含注册）、邀请室友；宿舍概览；费用账本、登记费用与分摊、确认分摊、登记付款、收款人核实、凭证查看。
2. 第二期：共同采购、维修工单。
3. 第三期：通知中心与提醒、月度报表与导出、成员管理（移除、重置密码、提醒设置）、手机端响应式、实时同步。

部署方式尚未决定（前端计划放 Vercel，后端另找托管），**本期不做部署**，但不得做出妨碍部署的选择（见 §4.6）。

## 2. 目标、非目标、反目标

**目标**

- 删掉外卖业务，保留并升级基础设施，后端升级到最新 Spring Boot + Java 21。
- 新建 React 前端，高保真还原第一期涉及的 Figma 画板。
- 金额计算精确、可复现；确认与付款两条状态线分开；重复提交不重复记账；越权访问被后端逐条拒绝。

**非目标（本期不做）**

- 共同采购、维修、通知中心、提醒、报表导出、成员移除与重置密码、手机端布局、WebSocket 实时同步、部署。
- 比例分摊（设计稿明确只做均分 / 自定义金额）。
- 创建第二间宿舍的页面（宿舍只通过首次初始化创建）。
- 净额结算（A 欠 B、B 欠 A 互相抵消）。

**反目标（做了就算失败，即使功能能跑）**

- 金额出现浮点误差，或同一笔费用的分摊之和 ≠ 总额。
- 确认分摊被当成已付款；付款人自己就能把账标成已结清。
- 网络重试或连点导致重复费用或重复付款记录。
- 前端隐藏了按钮但后端接口照样能越权调用。
- 凭证以永久公开 URL 暴露。
- 页面看起来像通用后台模板，而不像设计稿。

## 3. 方案取舍（已与用户确认）

**前端样式方案**

| 方案 | 取舍 | 结论 |
|---|---|---|
| Tailwind CSS + Radix 无样式组件 | 设计 token 直接进 Tailwind 主题；弹窗、下拉、日期等交互组件用 Radix，外观全部自定，还原度高、速度快 | **采用** |
| 纯手写 CSS Modules + CSS 变量 | 同样高还原，但输入框、弹窗、下拉、Toast 都要从零写，第一期工作量明显变大 | 不采用 |
| Ant Design 改主题 | 表单和表格现成、最快，但会带组件库默认风格，要和它较劲才能贴近设计稿 | 不采用 |

**后端版本**

| 方案 | 取舍 | 结论 |
|---|---|---|
| 重构时升级到最新 Spring Boot + Java 21 | 外卖业务大半要删，现在升级成本最低；解决本机 Java 26 与旧 Lombok 冲突；部署和简历更好看 | **采用** |
| 保持 Spring Boot 2.7 + JDK 8 | 改动最少，但 2.7 已停止维护，本机必须手动切 JDK 8 | 不采用 |

**访客体验**：用户明确不要演示账号、不要示例宿舍沙盒。

## 4. 已决定的做法

### 4.1 仓库结构

```
dorm-life-support/
├── server/          # 原 sky-take-out/ 改名；Maven 多模块保留
│   ├── tongshe-common/   # 原 sky-common
│   ├── tongshe-pojo/     # 原 sky-pojo
│   └── tongshe-server/   # 原 sky-server
├── web/             # 新 React 应用
├── docs/
└── Readme.md        # 重写为同舍项目说明
```

- Java 包名 `com.sky` 改为 `com.tongshe`，Maven groupId 也改为 `com.tongshe`。
- 从磁盘删除 `project-rjwm-admin-vue-ts/`、`mp-weixin/`、`nginx-1.20.2/`、`docs/design/Tongshe-Figma-Design.zip`、`db/` 下的外卖种子 SQL，以及对应的 `.gitignore` 条目。
- 旧的外卖规格和计划（`docs/superpowers/specs|plans/2026-06-*`）删除。
- `sky-take-out/CLAUDE.md` 改写为 `server/CLAUDE.md`，描述新结构；构建命令里的 JDK 8 说明换成 JDK 21。

### 4.2 后端改造

**删除**：所有外卖业务代码，包括 Dish、Setmeal、Category、Orders、ShoppingCart、AddressBook、Shop、Employee、Workspace、Report 的 controller、service、mapper、XML、entity、DTO、VO 和测试；`WeChatPayUtil`、`WeChatProperties`、`HttpClientUtil`、`AliOssUtil`、`AliOssProperties`；POI 依赖（报表在第三期再按需加回）。

**保留并改造**：

- `Result` 统一返回结构、`BaseException` 体系、`GlobalExceptionHandler`。
- `JacksonObjectMapper`：时间类型改用 ISO-8601 格式输出。
- `@AutoFill` 切面：填充 `createdAt`/`updatedAt`，以及有需要的 `createdBy`。
- `BaseContext`：保存当前用户 id。
- `JwtUtil` 与 `JwtProperties`：合并为**单一用户 realm**。请求头为 `Authorization: Bearer <token>`，有效期 7 天，密钥来自配置。
- AWS S3 上传（`AWSOssutil`）：改为私有对象，读取走短期预签名 URL（见 §4.5）。
- Redis 配置：依赖保留但本期**不依赖 Redis 实现任何业务**（见 §4.6）。

**升级**：

- Spring Boot 升到当前最新稳定版，Java 21。
- `javax.*` 改为 `jakarta.*`。
- MyBatis starter、PageHelper、Druid（或改用默认 HikariCP）升级到兼容版本。
- Knife4j 换成 springdoc-openapi。
- Lombok 升级到支持 Java 21 的版本。
- 密码哈希从 MD5 改为 BCrypt（`spring-security-crypto`，不引入整个 Spring Security）。
- 数据库结构用 **Flyway** 迁移管理，替代手工 SQL。
- 所有接口统一加 `/api` 前缀。

**分层约定沿用原项目**：controller → service 接口 → impl → MyBatis mapper + XML；controller 只返回 `Result<T>`。

### 4.3 鉴权与权限

- 登录：账号为手机号或学号，加密码。成功返回 JWT 和当前用户信息。
- 所有房间内数据走 `/api/rooms/{roomId}/...` 路径。用拦截器或切面统一校验“当前用户是该房间的**有效**成员”，不通过返回 403，前端显示“无房间权限”状态卡。
- 角色：`ADMIN`（房间管理员）和 `MEMBER`（房间成员）。维修人员角色留到第二期。
- 本期管理员独有的操作：生成或刷新邀请码。
- 逐条鉴权规则，以后端为准：
  - 确认分摊：只能确认本人那一份。
  - 登记付款：只能为本人那一份登记。
  - 核实收款：只有该费用的垫付人能操作。
  - 修改或作废费用：只有登记人能操作，且受 §4.4 的版本和结算限制。
- token 过期或无效返回 401，前端跳转登录页，并保留未提交的表单草稿（存 `sessionStorage`）。

### 4.4 领域规则

**首次初始化**

- 应用启动时，如果 `user` 表为空，就读取配置 `tongshe.bootstrap.*`：管理员姓名、手机号或学号、初始密码，宿舍的公寓名、楼栋、房间号、时区（默认 Asia/Shanghai）。
- 用这些配置创建管理员账号、房间和管理员成员关系。
- 只执行一次，执行后打印日志。配置缺失时启动失败并给出明确报错。

**邀请与加入**

- 管理员在“房间与成员”页点“邀请室友”，生成 6 位邀请码（大写字母加数字，去掉 0/O/1/I 等易混字符）。
- 邀请码 7 天有效；重新生成会让旧码立即失效。
- 加入页流程：输入邀请码 → 显示房间信息卡（公寓 · 栋 · 房号、管理员、现有人数）→ 未登录时在下方展开注册表单（姓名、手机号或学号、密码、确认密码）→ 点“确认加入 602”，完成注册并加入，然后自动登录。
- 已登录用户输入邀请码时，直接加入，不显示注册表单。
- 手机号或学号全局唯一；已是该房间成员时提示“你已经在 602 了”。
- 加入的成员**不承担**加入前的历史费用。

**忘记密码**：点击后提示“请联系宿舍管理员重置密码”。重置功能在第三期。

**费用**

- 字段：
  - 名称：必填，最多 40 字。
  - 总额：必填。
  - 分类：固定为 水电、网费、日用品、维修、其他。
  - 垫付人：从房间有效成员中选，默认是自己。
  - 发生日期：必填，不能晚于今天（按房间时区）。
  - 凭证：可选，最多 1 个文件。
  - 备注：可选，最多 200 字。
  - 分摊方式：均分或自定义金额。
  - 参与成员：至少 1 人。
- 编号：`E-YYYYMM-NNN`，按房间、按发生月份递增。
- 金额：
  - 用 `BigDecimal`，数据库 `DECIMAL(10,2)`。
  - 必须 > 0 且 ≤ 999,999.99，最多两位小数；拒绝负数、零和科学计数法。
  - 前后端都要校验，后端为准。
- **均分算法**：
  - 总额换算成分，除以人数取整。
  - 余下的分按参与成员的 `user_id` 升序，每人多分 1 分。
  - 例：100.00 ÷ 3 = 33.34 / 33.33 / 33.33。
  - 分摊结果作为快照持久化，之后成员改名或退出都不改写历史。
  - 前端预览用同样的算法，并显示“尾差 ¥0.01 已分配给 X”。
- **自定义金额**：各人金额之和必须等于总额，否则显示字段级错误，例如“已分摊 ¥99.99 / 总额 ¥100.00，还差 ¥0.01”。
- **确认状态线**（每份分摊）：`PENDING 待确认` → `CONFIRMED 已确认`，或 → `DISPUTED 有异议`。
  - 登记人自己的那一份在创建时自动确认。
  - 有异议的成员之后仍可以直接确认；登记人修改费用后，所有分摊重置为待确认。
  - 费用级状态由各份分摊汇总得出：“已确认 k/n”，全部确认后显示“全部确认”。
- **付款状态线**（每份分摊）：`UNPAID 未付款` → `PENDING_VERIFY 付款待核实` → `SETTLED 已结清`；收款人驳回时回到 `UNPAID`，并记录理由。
  - 垫付人自己的那一份在创建时直接为 `ADVANCED 已垫付`，视同已结清。
  - 只有已确认的份额才能登记付款。
  - 付款金额必须等于该份分摊金额，**不支持部分付款**。
  - 费用级付款状态：所有份额都已结清或已垫付时，显示“已结清”；否则显示“未付款”或“部分结清”。
- **修改与版本**：
  - `expense` 带 `version` 字段，使用乐观锁。
  - **触发重新确认的字段**：金额、参与人、分摊方式、垫付人。修改这些时，`version` 加一，重新生成分摊快照，所有份额重置为待确认（登记人自己的那份自动确认）。旧快照保留，可以在操作记录里查到。
  - **不触发重新确认的字段**：名称、备注、分类、凭证、发生日期。改发生日期**不重新生成编号**，编号只是登记时分配的标识。*（我的决定）*
  - “有效付款记录”指状态为 `PENDING_VERIFY` 或 `VERIFIED` 的 payment；`REJECTED` 不算。*（我的决定）*
  - 存在有效付款记录后，触发重新确认的字段都**不能再改**。后端返回业务错误，前端文案大意为：已有付款记录，请作废后重新登记一笔正确的费用。
  - 提交修改时如果 `version` 不匹配，返回 409，前端显示“费用内容已更新”状态卡和“查看最新费用”按钮。
- **作废**（用户决定：允许作废后重新登记）：
  - 登记人**随时**可以作废费用，作废时必须填写理由。
  - 作废后，该费用在列表里默认隐藏（可以筛选出来），不计入任何汇总。
  - 已 `VERIFIED` 的付款记录原样保留，在详情页和操作记录里仍然可见。
  - 处于 `PENDING_VERIFY` 的付款转为 `CANCELLED`，收款人不再收到核实待办。
  - 作废后的详情页显示醒目提示，大意为：已付的款请在微信里自行退回或抵扣。平台不处理退款。
  - 改正方式是重新登记一笔正确的费用，详情页提供“复制为新费用”按钮，预填原费用的内容。
- **新成员与历史费用**：新成员**不会被自动计入**加入前已登记的费用（分摊快照保证这一点）。后端不硬性禁止把新成员加入发生日期早于其加入日期的费用，因为 12/09 的电费分给 12/10 入住的人也可能合理。新建费用默认勾选全部有效成员，由登记人取舍。*（我的决定）*
- **汇总口径**（概览页和账本页必须使用同一套查询）：*（我的决定）*
  - 只统计未作废费用的当前版本份额。
  - **我的分摊** = 我在当月费用中所有份额之和 = 我已结清 + 我的待付款 + 我的待核实。
  - **我已结清** = 我的份额中 `SETTLED` 和 `ADVANCED`（我自己垫付的那一份）之和。
  - **我的待付款** = 我的份额中 `UNPAID` 之和，不论是待确认、已确认还是有异议。设计稿的 ¥262.15 就包含了待确认的份额。
  - **待核实**（`PENDING_VERIFY`）不计入待付款，在账本统计卡的副文案里单独显示。
  - **本月共同支出** = 所选月份的费用总额；**人均** = 总额 ÷ 当前有效成员数。
  - 账本页的“共同支出”卡跟随月份筛选；“我待确认”“我的待付款”两张卡统计全部未完成事项，不受月份限制。
  - “待结清”页签 = 房间内尚未全部结清的费用（任何一份不是 `SETTLED` 或 `ADVANCED`），方便垫付人追款。
- **操作记录**：
  - 每笔费用一张 `expense_event` 表，记录登记、修改（版本 n）、某人确认、某人提出异议（附理由）、某人登记付款、收款人核实或驳回、作废。
  - 费用详情页右侧的“操作记录”和概览页的“室友们的最新动态”都从这张表读取。
- **防重复提交**：
  - 创建费用、登记付款、核实收款三个写接口，都要求请求头 `Idempotency-Key`（前端每次打开表单时生成一个 UUID）。
  - 后端用 `idempotency_record` 表（`user_id + key` 唯一）保存首次请求的结果。同一个 key 再次请求时，直接返回首次结果，不再执行。
  - 前端在提交期间禁用按钮，并显示“提交中…”。
- **时区**：数据库存 UTC。“本月”“今天”这类边界按房间时区计算。

### 4.5 凭证文件

- 支持 JPG、PNG、PDF，单个文件不超过 10 MB，前后端都要校验。
- 上传接口：`POST /api/rooms/{roomId}/attachments`（multipart），返回 `attachmentId`；之后在创建费用或登记付款时引用这个 id。
- **使用一个新建的私有桶**，开启 Block Public Access。旧外卖项目的桶很可能是公开可读的，不复用。本地开发和集成测试用 **MinIO**（docker-compose / Testcontainers）作为 S3 替身，通过 endpoint 配置切换。*（我的决定；部署前需要用户在 AWS 上建好这个桶）*
- S3 对象为私有，key 带房间前缀。查看时调用 `GET /api/rooms/{roomId}/attachments/{id}/url`：先校验成员关系，再返回 10 分钟有效的预签名 URL。
- 凭证查看页（画板 29 `receipt`）：图片直接显示，PDF 用浏览器内置预览，附带下载按钮。
- 上传失败时，保留已填写的表单内容，并显示“重新选择凭证”。

### 4.6 不妨碍部署的约束

- 前端通过 `VITE_API_BASE_URL` 配置接口地址；本地开发用 Vite 代理把 `/api` 转发到 `localhost:8080`。
- 后端所有密钥和连接信息从环境变量或 `application-dev.yml` 读取，提供 `application-dev.yml.example`。
- 本期业务**不依赖 Redis**（防重复提交用 MySQL），这样“去掉 Redis 的部署方案”仍然可行。
- CORS 允许的来源从配置读取。

### 4.7 前端

- 技术栈：
  - Vite + React + TypeScript；
  - React Router 管路由，TanStack Query 管数据请求，react-hook-form + zod 管表单；
  - Tailwind CSS（`docs/design/dorm-life/tokens.json` 的颜色、间距、圆角、字号配置成主题），Radix 提供 Dialog、Select、Popover、Checkbox、Tabs、Toast；
  - lucide-react 线性图标（与设计稿的图标风格一致）。
- 字体：以 Figma 英文页的文字样式为准（设计系统标注为 Noto Sans 系列），由实现者用 `get_design_context` 核实后确定。字体栈末尾保留 `"PingFang SC", "Noto Sans SC"`，用来显示用户填写的中文姓名和费用名。
- **文案**：
  - 本文中的中文界面描述只表示含义，实际界面文案一律使用英文版 Figma 的原文。
  - Figma 里没有的新文案（注册表单、作废弹窗、禁用导航提示等），由实现者按同样的语气写英文。
- **格式**：
  - 日期写作 `Dec 10` 和 `Thursday, Dec 10`。
  - 金额保留人民币符号，写作 `¥ 1,248.60`。
  - 成员头像显示姓名的首字符。
  - 分类：Utilities、Internet、Supplies、Repairs、Other。
  - 付款方式：WeChat transfer (external)、Alipay (external)、Cash、Other。
- 布局：
  - 桌面优先，按设计稿 1440 宽度还原。
  - 左侧导航 224 px，顶栏 76 px，内容区左右留白 32 px，面板间隔 24 px。
  - 窗口低于 1280 px 时允许横向收缩，但不专门优化。手机端布局在第三期。
- **导航**：
  - 第一期可用：宿舍概览、费用账本、房间与成员（本期只有成员列表和“邀请室友”）。
  - 共同采购、维修进度、月度报表、通知中心显示在导航里，但为禁用态，悬停提示“第二期 / 第三期开放”。
  - 顶栏的铃铛同样禁用；房间切换器显示当前房间，本期只有一个房间时不展开。
- **同步状态**：顶栏的“同步正常”指示，根据最近一次请求是否成功显示：成功为“同步正常”，失败为“连接异常 · 最后更新 hh:mm”，附带刷新按钮。数据在窗口重新获得焦点时刷新，每 60 秒轮询一次。WebSocket 在第三期再做。
- 页脚去掉 “Sample data”，只显示当前年月，例如 “December 2026”。

**第一期页面与画板对应**

| 路由 | 画板 | 说明 |
|---|---|---|
| `/login` | 04 login | 登录；“使用邀请码加入房间”跳转 `/join` |
| `/join` | 05 join | 输入邀请码 → 房间信息卡 → 注册表单（新增，沿用设计稿样式）→ 加入 |
| `/rooms/:roomId` | 06 overview | 问候语与今日日期；本月账本卡（总额、笔数、我的分摊、我已结清、我的待付款）；“今天，先处理这些”（本期只列待我确认的费用和待我核实的付款）；最近 5 笔费用；室友最新动态 |
| `/rooms/:roomId/expenses` | 07 expenses | 三张统计卡；页签（全部 / 待我确认 / 待结清）；按月份筛选；按名称搜索；分页，每页 10 条；“导出明细”按钮本期隐藏 |
| `/rooms/:roomId/expenses/new` | 08 expense-new | 登记表单，右侧实时分摊预览 |
| `/rooms/:roomId/expenses/:id/created` | 09 expense-created | 登记成功页 |
| `/rooms/:roomId/expenses/:id` | 10 expense-detail / 11 expense-confirmed | 详情页；“确认我的分摊”“提出异议”（弹窗填写理由）；登记人可以看到“编辑”和“作废”；收款人在待核实的份额旁看到“核实到账 / 驳回”；“提醒”按钮本期隐藏 |
| `/rooms/:roomId/expenses/:id/edit` | 复用 08 | 编辑；提示“修改金额或参与人后需要重新确认” |
| `/rooms/:roomId/expenses/:id/pay` | 13 settlement | 登记线下付款：收款人只读，金额只读并等于我的份额，付款时间，付款方式（微信转账、支付宝、现金、其他，均为线下），可选凭证，以及必须勾选的“我已实际付款…” |
| `/rooms/:roomId/expenses/:id/paid` | 14 settlement-pending | 付款已提交，等待收款人核实 |
| `/rooms/:roomId/attachments/:id` | 29 receipt | 凭证查看 |
| `/rooms/:roomId/members` | 28 members | 成员列表与角色；管理员可以看到“邀请室友”（弹窗显示邀请码、有效期、复制按钮、重新生成按钮）；“房间边界”说明卡 |

画板 03 `states` 中与第一期相关的状态卡都要实现：无房间权限、登录已过期、还没有共同费用、分摊金额不一致、凭证上传失败、费用内容已更新、提交没有完成。

**还原标准**：
- 以英文页画板为准，实现时用 Figma MCP 的 `get_design_context` 和 `get_screenshot` 逐个对照。
- 英文画板节点：
  - login `16:320`、join `16:358`、overview `16:380`、expenses `16:528`、expense-new `16:685`、expense-created `16:834`；
  - expense-detail `16:916`、expense-confirmed `16:1048`、settlement `16:1312`、settlement-pending `16:1414`；
  - members `16:2954`、receipt `16:3062`、states `16:262`、system `16:202`。

### 4.8 数据模型（概要）

| 表 | 关键字段 |
|---|---|
| `user` | id, name, account（手机号或学号，唯一）, password_hash, created_at |
| `room` | id, apartment, building, room_no, timezone, created_at |
| `room_member` | id, room_id, user_id, role(ADMIN/MEMBER), status(ACTIVE/LEFT), joined_at；(room_id, user_id) 唯一 |
| `room_invite` | id, room_id, code（唯一）, expires_at, revoked, created_by |
| `expense` | id, room_id, code, title, category, total_amount, payer_id, occurred_on, note, split_method, attachment_id, version, status(ACTIVE/VOID), void_reason, created_by, created_at, updated_at |
| `expense_share` | id, expense_id, expense_version, user_id, amount, confirm_status, payment_status；当前版本的份额由 expense.version 筛选 |
| `payment` | id, share_id, payer_user_id, payee_user_id, amount, paid_at, method, attachment_id, status(PENDING_VERIFY/VERIFIED/REJECTED/CANCELLED), reject_reason, created_at, verified_at |
| `expense_event` | id, room_id, expense_id, actor_id, type, payload(JSON), created_at |
| `attachment` | id, room_id, object_key, file_name, content_type, size, uploaded_by, created_at |
| `idempotency_record` | id, user_id, idem_key, request_hash, response_json, created_at；(user_id, idem_key) 唯一 |

### 4.9 测试

- 后端：
  - 分摊算法、状态流转、权限判定写纯单元测试（TDD）。
  - Controller 和 Mapper 写集成测试，使用 **Testcontainers 启动 MySQL**（本机已有 Docker），替代原来依赖本地数据库的 `*IT` 测试。
  - 覆盖反目标里的每一条：分摊之和、重复提交、越权、已付款后禁止修改、版本冲突。
- 前端：用 Vitest + React Testing Library 测分摊预览逻辑（与后端用同一组测试用例数据）、金额输入校验和关键表单的提交流程。
- 手动验收：本地起完整系统，用两个浏览器分别登录两个账号，走完“登记 → 确认 → 登记付款 → 核实”和“修改 → 重新确认”这两条流程，并和 Figma 截图对照。

## 5. 用户在审阅后补充的决定

1. 已有付款记录的费用记错了：允许作废后重新登记（见 §4.4“作废”）。
2. 界面语言：只做英文界面，以 Figma 英文页为准（见 §1、§4.7）。

## 6. 留给实现者决定的事

- 最新 Spring Boot 的具体版本号，以及各依赖的兼容版本（以构建通过、测试全绿为准）。
- 是否把 Druid 换成 HikariCP。
- Tailwind 主题键名、组件目录结构、API 客户端的具体组织方式。
- Flyway 迁移的拆分粒度。
- 分页参数格式（沿用 PageHelper 的 page/pageSize 即可）。
- 测试数据工厂的写法。

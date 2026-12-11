# 同舍 · Figma 设计交付包

项目副本：`/Users/huangbaoxi/Code/dorm-life-support`。原项目 `sky-take-out` 未修改源码。本目录仅包含设计稿、设计资产生成器与交付说明，不包含宿舍业务实现。

## 如何查看

共 43 张画板：30 张桌面端界面与流程状态、10 张手机端画板、3 张设计规范画板。

**云端可编辑设计已完成：[打开同舍 Figma 设计](https://www.figma.com/design/EHdHz2iu5xS9CcqL4pG1UL/?node-id=9-251)。** 手机端入口：[手机费用确认](https://www.figma.com/design/EHdHz2iu5xS9CcqL4pG1UL/?node-id=9-3659)。

文件内页面为“同舍 · 宿舍生活支持系统”。共有 1,693 个可编辑文字图层、60 个 Auto Layout 组件、73 个变量、45 个文字样式、404 条已核验原型跳转。点击 Present，可选择桌面、手机或设计说明入口。版本记录：“同舍 v1.0 · 桌面管理端与手机关键流程”。

直接打开 `preview/index.html` 可以浏览全部画板。预览只展示设计状态，导航与主要操作可点击，不提供实际记账、登录、付款或文件上传服务。

## 离线导入备份

云端设计已通过 Figma 连接器直接生成，**无需再运行下面的导入器**。下述开发插件仅作为离线迁移备份，未经桌面运行验证。本地 `.fig` 尚未导出：桌面端停留在加载界面；连接器不提供原生文件导出。桌面端恢复后，可打开上方云端文件，通过 File → Save Local Copy 保存 `.fig`。

1. 在 **Figma 桌面端** 创建一个空白 Design 文件，命名为“同舍 · 宿舍生活支持系统”。
2. 打开 `Plugins → Development → New plugin`，创建一个 Design 插件，选择无需 UI 的模板。Figma 会为你的本地开发插件生成 `id`。
3. 把本包 `figma-plugin/code.js` 复制到该插件文件夹，替换模板 `code.js`。把本包 `manifest.json` 的字段合并到模板清单，**保留 Figma 刚生成的 `id`**。也可把生成的 `id` 填到本包清单后，通过 `Import plugin from manifest` 导入本包清单。
4. 运行“同舍 · 宿舍生活支持系统设计稿”。导入器会新增一个设计页，不删除已有画布内容。请等待生成完成。
5. 页面按设计规范、桌面端、手机端、可复用组件分区。选择“宿舍概览”或“手机 · 宿舍首页”，使用 Present 浏览原型。
6. 在 Figma 的文件菜单中保存本地副本，即可得到原生 `.fig` 文件。

清单没有虚构的插件 ID，ID 必须由 Figma 分配。字体优先选 PingFang SC，其次 Noto Sans SC 等中文字体；建议启用其中一种。如果最终回退 Inter，请手动替换成中文字体并检查换行。导入器重复运行会打开已经完成的设计页；要重新生成，先删除该设计页。

实现依据：[Figma 插件清单](https://developers.figma.com/docs/plugins/manifest/)、[字体加载](https://developers.figma.com/docs/plugins/api/properties/figma-loadfontasync/)、[原型连线 API](https://developers.figma.com/docs/plugins/api/properties/nodes-reactions/)。

## 直接使用 SVG

`Tongshe-Figma-Canvas.svg` 和 `screens/` 保留为静态矢量备份。原生可编辑结构、组件和交互请使用上方云端文件。

## 文件说明

- `DESIGN.md`：项目观察、范围、视觉规格、金额与权限规则。
- `SCREENS.md`：全部画板目录。
- `HANDOFF.md`：主要流程、关键状态与开发映射建议。
- `design-data.json`：原始结构化设计数据。
- `tokens.json`：颜色、间距、圆角、字体与画板尺寸。
- `figma-plugin/`：Figma 导入器。
- `screens/`：独立 SVG 画板。
- `preview/`：本地评审预览。
- `source/`：设计资产生成器；与业务代码完全独立。
- `cloud-import/completed-state.json`：已创建画板、组件与变量的 Figma ID。
- `cloud-import/final-audit.json`、`prototype-result.json`：原生图层和跳转验证记录。
- `preview/figma-*.png`：已检查的 Figma 原生渲染图。

如需重新导出资产，在本目录运行 `node source/package.mjs`。这是设计资产构建，不会启动或修改 Spring Boot、Vue 或微信小程序。

## 验证边界

本地检查包括全部 43 张画板、页面目标、示例金额与文字布局。云端检查包括全部画板与文字数量、中文字体、组件、变量、样式以及 404 条交互读回核验；无缺失字体和无效文字尺寸。已目视检查 Figma 渲染的桌面概览、维修详情、手机费用确认。所有交互为设计原型，不连接真实业务。云端设计已保存；本地 `.fig` 文件尚未生成。

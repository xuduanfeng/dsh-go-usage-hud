# dsh-go-usage-hud

dsh-Go 原生界面上的「用量与费用」：输入框上方一行状态条、一个可展开的面板、**每轮结束在回合脚注显示本轮费用**，以及「复制用量」动作。

## 适用平台

- **宿主**：**dsh-Go 手机端**（安卓 / iOS / 鸿蒙的本机引擎），依赖宿主注入的 `dshGo` 服务。
- 网页版 DSH（`dsh web`）没有 `dshGo` 服务：插件不会激活，原生界面不显示。
- **已验证**：dsh-Go 鸿蒙端 1.4.1（HarmonyOS 7.0.0.111 / API 26）。

这是桥内建同一套逻辑的**可装卸副本**——装到手机上就能看到效果，改样式发个新版本即可，不必重 compose runtime、重打 HAP。

## 装上会得到什么

| 位置 | 内容 |
|---|---|
| 输入框上方状态条 | 0.2.0 起：`本轮¥0.12 · 会话¥0.22 · 余¥33`（≤24 字，放不下时先舍余额、再舍会话，点开面板） |
| 面板「用量与费用」 | 本会话估算、总 tokens、缓存命中、账户余额、**本轮费用 / 本轮 tokens**、上下文占用、费用分项、模型表、高峰/空闲 tokens、缓存节省 |
| 回合脚注 | 每轮结束显示 `本轮 ¥0.12` |
| 加号面板胶囊 | 「复制用量」，把本会话小结复制到剪贴板 |

计价比「整段按一个价」准：每个 assistant 采样按**它自己的时间戳与模型**计价，跨峰谷、flash/pro 混用都按当时单价；同一次尝试重复上报会替换而不是重复计费，`llm/retry-started` 才开新尝试。

## 安装

手机上（本机引擎）：

```
plugin_manager install_bundle  dsh-go-usage-hud@latest --registry=https://registry.npmjs.org/
```

或在 App 的「插件」界面搜索包名。要求：

- **registry 上无安装脚本的纯 JS 包**（本包满足：无 `postinstall`、无原生依赖）；
- dsh-Go 本机引擎（鸿蒙目前只支持 registry 纯 JS 包；安卓 / iOS 同样建议从注册表安装），本地 `.tgz` / git 地址在鸿蒙会得到 `[OHOS_PLUGIN_UNSUPPORTED]`；
- 旧 runtime（宿主没注入 backend）会得到 `[OHOS_PLUGIN_INSTALL_UNAVAILABLE]`。

升级：先 `remove_bundle` 再 `install_bundle`（宿主给的 `nextStep` 就是这么写的）。

## 0.2.0 变更

- 状态条改成「本轮 + 会话」口径：`本轮¥0.12 · 会话¥0.22 · 余¥33`。装不下的字段按「先舍余额、再舍会话」的顺序退让，所以 24 字上限内总有本轮数字。
- 原因：App 1.3.0 上 `turn.note` 没有渲染出来——插件详情里「回合尾注」开关是开的，「原生界面」也显示正常、无违规，但回复脚注行末尾始终没有那行字。把本轮费用放到确定能显示的状态条上，先在真机上看得到。
- 回合脚注的声明和宿主半侧调用都保留，App 修好或新版支持后不需要再改；面板的「本轮费用 / 本轮 tokens」也没动。

## 与内建那份的关系

`dsh-go-bridge` 里已内建同一个包名之外的贡献（`dsh-go-cost`）：状态条、面板、每轮脚注都是同一份代码。两者可以并存：

- 想**先看效果、反复调样式** → 用本插件（发版即可，不用重打包）；
- 想**开机就有、离线可用、换机不用装** → 用内建；
- 定稿后建议只留一个，避免同一屏出现两行状态条。

本包的 `lib/cost-banner.js`、`lib/usage-hud.js` 是下面两个文件的原样副本，改动请两边同步：

```
runtime/bridge/dsh-go-bridge/lib/native/cost-banner.js
runtime/bridge/dsh-go-bridge/lib/native/usage-hud.js
```

## 开发与自检

```
node --test test/index.test.js                  # 5 个用例：峰谷、取整、逐轮计价、重试、状态条口径
node <repo>/sdk/plugin-kit/bin/check.mjs --load .   # 原生界面能显示什么、宿主半侧注册了什么
```

`check.mjs` 期望看到：

```
原生界面能显示（状态条 1 · 面板 1 · 回合尾注 1）
已加载宿主半侧：3 项可用
视图 hud · session.tab / features / chat.panel · zh-CN / en-US：能显示
```

## 口径与边界

- 单价表：`deepseek-flash` 命中 0.02 / 未命中 1 / 输出 4（元/百万 token，空闲价），`deepseek-v4-pro` 0.15 / 4.5 / 13.5；高峰（北京时间周一至周五 9:00–12:00、14:00–18:00，不含法定节假日）翻倍。
- 金额向上取整到分：`0.105 → 0.11`，不足一分显示 `<0.01`，绝不把账单说少。
- 冷会话（引擎没 attach 会话对象）时，用 `sessionQuery.readSession` 重放会话日志计价，所以重启 App 也有数。
- 账户余额来自 `deepseekAccount.getBalance`，5 分钟缓存；取不到显示 `—`。
- 估算值，以官方账单为准。

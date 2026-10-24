# 问径交互原型：开源复用记录

核查日期：2026-10-14。依据用户提供的前端组件调研，查看官方仓库、公开源码、版本信息与许可证后固定以下实现。此记录区分“直接内联第三方代码”和“参考交互组织方式后编写领域实现”，不把视觉相似称为组件复用。

## 直接内联的组件

| 组件 | 固定版本 / 文件 | 用途 | 许可 |
| --- | --- | --- | --- |
| [Marked](https://github.com/markedjs/marked/releases/tag/v18.1.1) | `vendor/marked-18.1.1.umd.js` | 对话中的列表、引用、表格与代码块渲染；浏览器全局 `marked` | MIT；完整上游许可保存在 `vendor/LICENSE-marked.txt`（另含上游 Markdown 声明） |
| [DOMPurify](https://github.com/cure53/DOMPurify/releases/tag/3.4.17) | `vendor/purify-3.4.17.min.js` | 净化 Markdown 生成的 HTML；浏览器全局 `DOMPurify` | 上游标注 Apache-2.0 / MPL-2.0；本次保存并使用 Apache-2.0 许可，见 `vendor/LICENSE-DOMPurify.txt` |

Marked 分发文件来自其固定版本发布包：<https://cdn.jsdelivr.net/npm/marked@18.1.1/lib/marked.umd.js>。DOMPurify 文件来自官方仓库固定标签：<https://raw.githubusercontent.com/cure53/DOMPurify/3.4.17/dist/purify.min.js>。CDN 只用于开发时获取已固定文件；交付 HTML 内联这些文件，运行时不请求 CDN、不请求模型 API。

DOMPurify 的官方发布信息在核查时为 3.4.17，用户调研材料中为 3.4.16；因此采用已实际下载的 3.4.17。不将用户材料中的版本号不加验证地写入交付。

渲染调用采用 Marked 官方推荐的组合：`DOMPurify.sanitize(marked.parse(text))`。DOMPurify 生成的 HTML 不再拼接未转义的用户字符串。原文、用户输入与领域状态仍由本项目管理，Markdown 库不承担流程判断。

打包时保留代码的许可证头，并将完整许可文本放入单文件的许可说明中。移除两个分发文件末尾的 `sourceMappingURL` 注释，避免浏览器开发工具尝试读取未随包附带的 map；不更改库本身的执行逻辑。DOMPurify 分发包还带有 Babel/regenerator 辅助代码的 MIT 标记，应保留该标记及对应许可。

原始下载文件 SHA-256：

- Marked：`b82b9334406d8bdd16b6236c08de1cb65b2a859873ca9503d9cc0b292ca3c12a`
- DOMPurify：`cd37898f9782adf54820c413191b5691803f0f137c799d6edcfd38523b4c2c31`

两份文件已通过 `node --check` 语法检查。浏览器行为需以本原型实际测试为准，不由库的宣传语推断“所有浏览器完全一致”。

## 已查看源码、借鉴组织方式的项目

### vanilla-chatgpt

- 官方项目：[casualwriter/vanilla-chatgpt](https://github.com/casualwriter/vanilla-chatgpt)。MIT。
- 核查版本：提交 `5e979d27dac8f95811f5820c5da3c84b8c375e1e`；[具体源码](https://github.com/casualwriter/vanilla-chatgpt/blob/5e979d27dac8f95811f5820c5da3c84b8c375e1e/source/vanilla-chatgpt.js)。仓库 README 标记界面 v0.70；独立 API 文件头标记 v0.60，不能混写为同一个版本。
- 可复用的思想：消息历史与呈现层分开；增量消息与完成回调分开；一次生成有独立控制器；导出对话有独立入口。
- 本项目落地：记录用户请求和助手反馈；模拟流保留当前输出位置；停止后可继续或改问；完成状态与停止状态分别保存；可导出研究记录。结果区展示当前演示材料，对话区明确标记回复是否完成。
- 不直接复制其网络请求、API 密钥存储、语音功能和 SSE 解析。这里是本地固定情境演示，无法使用其原始网络层来假装真实检索。

### StatelessChatUI

- 官方项目：[Virtual0ps/StatelessChatUI](https://github.com/Virtual0ps/StatelessChatUI)。Apache-2.0；官方许可声明为 Copyright © 2025 SRWare。
- 核查版本：提交 `477035e44b336c4cf1ac8bc62751206c682f5337`；[具体源码](https://github.com/Virtual0ps/StatelessChatUI/blob/477035e44b336c4cf1ac8bc62751206c682f5337/chat.html)。HTML 中 `APP_VERSION` 为 `1.01`。
- 已查看的具体机制：`messages` 保存对话；`assistantBuffer` 累加文本；`scheduleRender` 以 150ms 间隔合并渲染；`setStreamingState` 同步发送与停止按钮；`finally` 收尾；只在阅读位置接近底部时自动滚动，并提供回到底部按钮；JSON 导入导出与界面呈现分开。
- 本项目落地：响应以缓冲文本逐段呈现，生成可停止/继续/直接完成；用户向上阅读时不抢滚动；聊天记录与右侧材料共用同一份状态；可导出带澄清、选择和判断的记录。
- 本项目使用自编领域状态机实现这些通用模式，不整段复制此项目的界面、简易 Markdown 解析器、模型设置或网络层。原项目的“思考”展示不用于模拟模型私有思考；本项目只展示明确的任务进度和可见结果。

这两个项目是小型原生 JavaScript 参考实现，证明单文件能承载聊天交互；它们不提供现成的科研流程、文献对照或双栏成果管理。双栏布局、成果卡操作、关键澄清、条件变更导致旧判断失效、撤销、13 个方向的独立状态均由本项目按科研工作流实现。

## 交互复用边界

用户调研中的 webdevpuneet 聊天片段与标点流式示例只作为建议请求、打字反馈的设计线索，本次未复制其源码；未核实的许可不作为直接复制依据。未验证的 progress-tracker 不引入。原生 `<dialog>` / `<details>` 配合按钮、表单标签和键盘焦点完成澄清与展开；顶部三阶段用可操作按钮和状态样式实现。

交互验收应检查行为变化，而非只检查动画：改动身份匹配条件应更新相应方向的可行性提示；加入/移出文献应改变参考集合；修改变量规则应使旧复核失效；保存或撤销研究决定应改变方向状态并出现在记录中。模拟流式只是反馈层，不替代这些状态变化。

## 2026-10-15 · v3 知识库与界面参考

本轮按“近三年创建、超过 2,000 stars”筛选，近三年按 2023-10-15 至 2026-10-15 计算；不是把老项目最近有提交等同于新项目。以下为核查时 GitHub 官方 API 返回值，星数随时间变化。证据保存在 research 对应 JSON。

| 项目 | 创建日期 | Stars | 本次落地 |
| --- | --- | ---: | --- |
| [assistant-ui](https://github.com/assistant-ui/assistant-ui) | 2023-11-22 | 12,559 | 保留对话、任务状态和成果材料的明确分工；输入框直接附加论文。 |
| [prompt-kit](https://github.com/ibelick/prompt-kit) | 2025-02-10 | 3,122 | 文件选择与拖放共用处理入口；来源标记紧贴文献；边界详情按需展开。 |
| [OpenPanel](https://github.com/Openpanel-dev/openpanel) | 2024-02-29 | 7,143 | 借鉴工具型界面的列表、细分隔线、紧凑工具栏与信息层级；没有复制其 AGPL 源码。 |

prompt-kit 已查看 `components/prompt-kit/file-upload.tsx` 与 `source.tsx`，提交 `5a9496635cc0e1bf7679fe2a9e35d9b36b99c08a`。具体借鉴拖放计数避免进入子元素时闪烁、多选文件、选完清空输入以便重选、来源详情单独展开。使用本项目的原生 JavaScript 独立实现这些交互模式；没有把 React 组件原样打包，也没有复制外站 favicon 请求。官方 API 声明 MIT；本轮未成功取得独立 LICENSE 文件，因此不以此作为直接复制源码的授权依据。

得到大脑的[官方知识库添加文件说明](https://doc.biji.com/docs/D4wSweNN4isT6dk7h59cMohlnXb/)提供“文件入库 → 组织 → 后续检索调用”的产品参考。切问学术的[官方产品介绍](https://qiewenpaper.com/zh/home)提供研究工作区、来源追溯与知识积累的参考。本次没有仿造其商标或声称移植其能力；页面文案和视觉由问径独立实现。

### 真实引入的新增库

[Mozilla PDF.js](https://github.com/mozilla/pdf.js)，`pdfjs-dist` 5.6.205，Apache-2.0。从本机已提供的固定版本包复制 legacy 主模块与 worker，保留 LICENSE-pdfjs.txt。主模块与 worker 以 base64 内联进单文件，通过模块导入及 Blob worker 运行；没有运行时 CDN 请求。参照[官方示例](https://mozilla.github.io/pdf.js/examples/)的 getDocument / 页面读取流程，用 getTextContent 提取正文。

入库、按页提取、本机存储、关键词匹配为真实功能。没有安装或宣称运行 embedding、OCR、联网检索或研究判断模型。扫描件明确提示未识别文字，预置网络文献信息不能冒充全文。

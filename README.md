# Yarayhoo 的个人博客

一个支持 **账号登录、在线发文章、发评论** 的动态博客。前端是原生 JavaScript 单页应用，后端使用 WorkBuddy 云服务（账号登录 + PostgreSQL 数据库 + 行级安全策略），无需自建服务器。

- **线上地址**：<https://yarayhoo-blog.app.workbuddy.host/?sharecode=C6YL7SVMAV>
- **源码仓库**：<https://github.com/Yarayhoo/yarayhoo.github.io>
- **原域名**：<https://yarayhoo.github.io> 提供只读静态镜像，可正常浏览全部文章，并提供前往交互版（登录 / 评论 / 写作）的入口。

## 功能

- **多种登录方式**：WorkBuddy 账号一键登录、微信扫码/授权登录、手机号验证码登录、邮箱验证码登录；统一写入 `owner_id = auth.uid()` 的用户身份
- **在线写作**：站长可在网页端直接写文章、编辑文章、上传标签与摘要、实时 Markdown 预览、发布或存为草稿
- **文章管理**：编辑、删除、草稿箱；支持按标题、标签或正文内容搜索；按标签筛选；加载更多
- **评论系统**：登录后发表评论（1000 字以内），可删除自己的评论；站长可管理所有评论
- **站长认领**：站点首次启用时，首位登录用户可点击「认领站长」获得发文权限，之后其他用户只能评论
- **我的主页**：查看个人身份、自己的评论、草稿箱（站长）
- **账户设置**：`#/settings` 支持修改昵称、上传或填写头像链接、个性签名；头像上传在浏览器端自动裁剪压缩，上传图片以受限的 `data:image/...` 形式保存，外链仅允许 `http(s)`；修改后评论、文章与个人主页会同步显示新昵称与头像
- **站长设置**：站长可在账户设置页自定义全站背景（默认纸墨 / 纯色 / 渐变 / 图片，支持快速预设、遮罩与模糊），保存后所有访客生效并自动适配深浅色主题的对比度；同时提供「清空全部文章」危险操作
- **阅读体验**：Markdown 渲染（标题、列表、引用、代码高亮、表格、图片）、阅读进度条、深浅色主题、移动端适配
- **安全**：数据库行级安全策略（RLS）作为权限边界；Markdown 渲染全程 HTML 转义并过滤危险链接协议

## 目录结构

```text
.
├── index.html                     # 单页应用入口（WorkBuddy 交互版）
├── assets/
│   ├── css/style.css              # 全部样式（深浅双主题）
│   ├── js/
│   │   ├── app.js                 # 认证、路由与各页面视图
│   │   ├── api.js                 # 数据访问层（文章 / 评论 / 资料 / 站点设置 / 站长身份）
│   │   ├── cloud.js               # 云服务 SDK 初始化
│   │   ├── config.js              # 公开配置（publicConfig）与站点信息
│   │   ├── markdown.js            # Markdown 渲染器（浏览器版）
│   │   └── utils.js               # 日期、头像、提示、确认框等工具
│   ├── vendor/
│   │   └── workbuddy-cloud.global.js  # 官方 SDK 浏览器构建（本地生成，不入库）
│   └── favicon.svg
├── content/
│   ├── about.md                   # 「关于」页正文（运行时读取）
│   └── posts/                     # 静态镜像文章源稿（初始示例文章已清空）
├── docs/                          # GitHub Pages 静态镜像（脚本生成，勿手改）
├── scripts/
│   ├── fetch-sdk.mjs              # 按需下载官方云 SDK 到 assets/vendor/
│   ├── build-static.mjs           # 生成 docs/ 静态镜像
│   ├── mirror.css / mirror.js     # 静态镜像补充样式与交互
│   └── serve.mjs                  # 本地静态预览服务器
├── .nojekyll
└── README.md
```

> `assets/vendor/workbuddy-cloud.global.js` 不随仓库提交（其中包含官方 SDK 自带的公开平台常量，提交会触发 GitHub 密钥扫描告警）。克隆仓库后先执行 `node scripts/fetch-sdk.mjs` 生成该文件。

## 数据库与权限模型

云端 PostgreSQL 中共有五张表，均开启 RLS：

| 表 | 用途 | 关键权限策略 |
| --- | --- | --- |
| `posts` | 文章 | 所有人可读已发布文章；站长可读草稿；仅站长可新增 / 修改 / 删除 |
| `comments` | 评论 | 所有人可读；登录用户可新增（`owner_id = auth.uid()`）；本人或站长可删除 |
| `profiles` | 用户资料 | 所有人可读展示用昵称 / 头像 / 签名；仅本人可新增、修改、删除自己的记录（`owner_id = auth.uid()`） |
| `site_settings` | 站点设置 | 所有人可读（页面背景）；仅站长可新增 / 修改；仅单行 `id = 1` |
| `site_roles` | 站长身份 | 所有人可读；登录用户可插入唯一一条记录（`id = 1` 主键约束），实现「首位登录用户认领站长」 |

写入类策略均校验 `owner_id = auth.uid()` 或站长身份，前端不会也不能伪造作者身份。站长修改背景与清空文章同样由 `site_roles` 的 RLS 策略在数据库层校验。

## 路由

使用 hash 路由，静态托管无需额外重写规则：

| 地址 | 页面 |
| --- | --- |
| `#/` | 首页（搜索、标签筛选、文章列表） |
| `#/post/:id` | 文章详情与评论 |
| `#/write` | 写新文章（站长） |
| `#/edit/:id` | 编辑文章（站长） |
| `#/me` | 我的主页（登录后） |
| `#/settings` | 账户设置（资料、账号、站长设置） |
| `#/login` | 登录页 |
| `#/about` | 关于 |

## 本地预览

```bash
node scripts/fetch-sdk.mjs   # 首次使用：下载官方 SDK 到 assets/vendor/
node scripts/serve.mjs
# 打开 http://127.0.0.1:3000
```

> **注意**：云服务按应用发布域名做精确的 Origin 校验，OAuth / 验证码登录也需要已发布的 HTTPS 回调地址。本地只能预览界面，数据读写与登录需要在线上应用地址中验证。

## 配置

`assets/js/config.js` 保存云服务开通时返回的 `publicConfig`：

- `endpoint`：当前应用的数据面地址
- `oauthRelayBaseUrl`：WorkBuddy 账号登录与微信登录的 OAuth Relay 地址
- `publishableKey`：应用公开标识（不含权限，权限由服务端 Origin 校验与 RLS 保证）

> 这三个值不是密钥，可以出现在前端代码中；真正敏感的凭据不要写进仓库。

## 使用流程

1. 打开线上地址，点击右上角「登录」，可以选择「使用 WorkBuddy 登录」「微信登录」「手机号验证码」「邮箱验证码」；
2. 首次使用时，页面会提示「认领成为本站站长」，点击后获得发文权限（站点现已完成认领）；
3. 点击「写文章」，填写标题、摘要、标签与正文，可切换「预览」查看排版，选择「发布文章」或「存为草稿」；
4. 任意用户登录后，可在「我的主页 → 账户设置」修改昵称、头像与个性签名；
5. 站长在「账户设置 → 站长设置」中可设置全站背景，或使用「危险操作 → 清空全部文章」清空博客内容；
6. 其他用户登录后，可在任意文章下方发表评论；站长可以删除任何评论、编辑或删除文章。

> 当前博客的初始示例文章已清空，数据库 `posts`、`comments` 为空，文章序号从 1 重新开始。

> 微信、手机号、邮箱登录需在云服务管理面板的「登录方式」中启用；未启用时页面会给出「尚未开启」的提示。WorkBuddy 账号登录默认开启。

## 部署

- **交互版**：通过 WorkBuddy「发布应用」部署（与云服务共用同一个应用身份与域名，登录回调才能生效）。分享链接是 `https://yarayhoo-blog.app.workbuddy.host/?sharecode=C6YL7SVMAV`，其中 `sharecode` 用于给首次访问的浏览器建立访问 Cookie，请保留完整链接。修改 `index.html` 或 `assets/` 后需要重新发布才会更新线上。
- **原域名静态镜像**：GitHub Pages 从 `main` 分支的 `/docs` 目录发布，展示 `yarayhoo.github.io` 的只读博客镜像。内容由 `content/` 下的 Markdown 生成，更新内容后执行：

  ```bash
  node scripts/build-static.mjs   # 重新生成 docs/
  git add docs && git commit -m "更新静态镜像" && git push
  ```

- GitHub 仓库：`https://github.com/Yarayhoo/yarayhoo.github.io`。

## 安全说明

- 所有用户输入在写入 DOM 前统一转义；Markdown 渲染器默认不透传原始 HTML，并拦截 `javascript:` / `data:` 等协议。
- 头像与背景图片仅接受 `http(s)` 链接或受限的 `data:image/(png|jpeg|webp|gif);base64` 数据；背景颜色 / 渐变只接受规范化后的十六进制颜色。SVG 图片与 `javascript:` 等协议会被拒绝。
- 数据库不依赖前端判断权限：读写限制由 RLS 策略与表授权执行。
- 评论长度限制 1000 字，昵称 24 字，个性签名 120 字，标题 80 字，摘要 200 字，标签最多 8 个，前后端双重校验。
- 官方 SDK 浏览器构建（`assets/vendor/workbuddy-cloud.global.js`）不纳入版本库，避免其中的公开平台常量触发 GitHub 密钥扫描；部署前用 `scripts/fetch-sdk.mjs` 生成。
- 不在代码、日志或仓库中保存任何服务端密钥或用户令牌。

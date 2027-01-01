# Yarayhoo 的个人博客

一个支持 **账号登录、在线发文章、发评论** 的动态博客。前端是原生 JavaScript 单页应用，后端使用 WorkBuddy 云服务（账号登录 + PostgreSQL 数据库 + 行级安全策略），无需自建服务器。

- **线上地址**：<https://yarayhoo-blog.app.workbuddy.host/?sharecode=C6YL7SVMAV>
- **源码仓库**：<https://github.com/Yarayhoo/yarayhoo.github.io>
- GitHub Pages（`yarayhoo.github.io`）会自动跳转到上面的线上地址。

## 功能

- **账号登录**：使用 WorkBuddy 账号一键登录，退出登录，登录态自动保持与续期
- **在线写作**：站长可在网页端直接写文章、编辑文章、上传标签与摘要、实时 Markdown 预览、发布或存为草稿
- **文章管理**：编辑、删除、草稿箱；支持按标题、标签或正文内容搜索；按标签筛选；加载更多
- **评论系统**：登录后发表评论（1000 字以内），可删除自己的评论；站长可管理所有评论
- **站长认领**：站点首次启用时，首位登录用户可点击「认领站长」获得发文权限，之后其他用户只能评论
- **我的主页**：查看个人身份、自己的评论、草稿箱（站长）
- **阅读体验**：Markdown 渲染（标题、列表、引用、代码高亮、表格、图片）、阅读进度条、深浅色主题、移动端适配
- **安全**：数据库行级安全策略（RLS）作为权限边界；Markdown 渲染全程 HTML 转义并过滤危险链接协议

## 目录结构

```text
.
├── index.html                     # 单页应用入口
├── assets/
│   ├── css/style.css              # 全部样式（深浅双主题）
│   ├── js/
│   │   ├── app.js                 # 认证、路由与各页面视图
│   │   ├── api.js                 # 数据访问层（文章 / 评论 / 站长身份）
│   │   ├── cloud.js               # 云服务 SDK 初始化
│   │   ├── config.js              # 公开配置（publicConfig）与站点信息
│   │   ├── markdown.js            # Markdown 渲染器（浏览器版）
│   │   └── utils.js               # 日期、头像、提示、确认框等工具
│   ├── vendor/
│   │   └── workbuddy-cloud.global.js  # 云 SDK 官方浏览器构建（本地内置，不依赖外部 CDN）
│   └── favicon.svg
├── content/
│   ├── about.md                   # 「关于」页正文（运行时读取）
│   └── posts/                     # 最初 5 篇示例文章的 Markdown 源稿（已导入数据库）
├── scripts/serve.mjs              # 本地静态预览服务器
├── .nojekyll
└── README.md
```

## 数据库与权限模型

云端 PostgreSQL 中共有三张表，均开启 RLS：

| 表 | 用途 | 关键权限策略 |
| --- | --- | --- |
| `posts` | 文章 | 所有人可读已发布文章；站长可读草稿；仅站长可新增 / 修改 / 删除 |
| `comments` | 评论 | 所有人可读；登录用户可新增（`owner_id = auth.uid()`）；本人或站长可删除 |
| `site_roles` | 站长身份 | 所有人可读；登录用户可插入唯一一条记录（`id = 1` 主键约束），实现「首位登录用户认领站长」 |

写入类策略均校验 `owner_id = auth.uid()`，前端不会也不能伪造作者身份。

## 路由

使用 hash 路由，静态托管无需额外重写规则：

| 地址 | 页面 |
| --- | --- |
| `#/` | 首页（搜索、标签筛选、文章列表） |
| `#/post/:id` | 文章详情与评论 |
| `#/write` | 写新文章（站长） |
| `#/edit/:id` | 编辑文章（站长） |
| `#/me` | 我的主页（登录后） |
| `#/login` | 登录页 |
| `#/about` | 关于 |

## 本地预览

```bash
node scripts/serve.mjs
# 打开 http://127.0.0.1:3000
```

> **注意**：云服务按应用发布域名做精确的 Origin 校验，WorkBuddy 账号登录也需要已发布的 HTTPS 回调地址。本地只能预览界面，数据读写与登录需要在线上应用地址中验证。

## 配置

`assets/js/config.js` 保存云服务开通时返回的 `publicConfig`：

- `endpoint`：当前应用的数据面地址
- `oauthRelayBaseUrl`：WorkBuddy 账号登录的 OAuth Relay 地址
- `publishableKey`：应用公开标识（不含权限，权限由服务端 Origin 校验与 RLS 保证）

> 这三个值不是密钥，可以出现在前端代码中；真正敏感的凭据不要写进仓库。

## 使用流程

1. 打开线上地址，点击右上角「登录」，选择「使用 WorkBuddy 登录」并完成授权；
2. 首次使用时，页面会提示「认领成为本站站长」，点击后获得发文权限；
3. 点击「写文章」，填写标题、摘要、标签与正文，可切换「预览」查看排版，选择「发布文章」或「存为草稿」；
4. 其他用户登录后，可在任意文章下方发表评论；站长可以删除任何评论、编辑或删除文章。

## 部署

- 交互式站点通过 WorkBuddy「发布应用」部署（与云服务共用同一个应用身份与域名，登录回调才能生效）。
- 源码同时托管在 GitHub：`https://github.com/Yarayhoo/yarayhoo.github.io`。
- GitHub Pages 只能托管静态文件，无法运行登录与数据持久化所需的云端能力，因此 `index.html` 在 `yarayhoo.github.io` 域名下会自动跳转到线上应用地址；两处共用同一份源码。
- 发布后的分享链接是 `https://yarayhoo-blog.app.workbuddy.host/?sharecode=C6YL7SVMAV`，其中 `sharecode` 用于给首次访问的浏览器建立访问 Cookie，请保留完整链接。

## 安全说明

- 所有用户输入在写入 DOM 前统一转义；Markdown 渲染器默认不透传原始 HTML，并拦截 `javascript:` / `data:` 等协议。
- 数据库不依赖前端判断权限：读写限制由 RLS 策略与表授权执行。
- 评论长度限制 1000 字，标题 80 字，摘要 200 字，标签最多 8 个，前后端双重校验。
- 不在代码、日志或仓库中保存任何服务端密钥或用户令牌。

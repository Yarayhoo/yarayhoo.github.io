# Yarayhoo 的个人博客

一个零依赖、Markdown 驱动的静态博客，源码与生成结果同仓库托管于 GitHub Pages。

访问地址：<https://yarayhoo.github.io>

## 功能

- **文章**：Markdown 写作，Front Matter 元信息（标题、日期、标签、摘要）
- **首页**：个人介绍 + 最新文章列表 + 分页
- **归档**：按年份分组的时间线
- **标签**：标签云与标签文章列表
- **搜索**：全站全文搜索（标题、摘要、标签、正文），支持 `?q=` 链接分享
- **文章页**：自动目录（滚动高亮）、阅读进度条、阅读时长、上一篇 / 下一篇、代码高亮与一键复制
- **关于页**：独立 Markdown 页面
- **深浅色主题**：跟随系统，可手动切换并记住偏好
- **订阅与 SEO**：RSS（`feed.xml`）、`sitemap.xml`、`robots.txt`、Open Graph、JSON-LD、404 页面
- **响应式**：手机、平板、桌面均可正常阅读

## 目录结构

```text
.
├── content/
│   ├── about.md            # 关于页内容
│   └── posts/              # 所有文章（Markdown）
├── scripts/
│   ├── build.mjs           # 站点生成脚本
│   ├── new-post.mjs        # 新建文章
│   ├── serve.mjs           # 本地预览服务器
│   └── lib/markdown.mjs    # Markdown 渲染器
├── assets/                 # 样式、交互脚本、图标
├── site.config.mjs         # 站点名称、简介、每页文章数等
├── package.json
│
├── index.html              # ↓ 以下均为构建产物（自动生成，请勿手改）
├── posts/  page/  archives/  tags/  about/  search/
├── 404.html  feed.xml  sitemap.xml  search.json  robots.txt
```

## 环境要求

- Node.js 18 及以上（当前使用 Node 22 验证）
- 无需安装任何 npm 依赖

## 常用命令

```bash
# 新建一篇文章（自动生成 Front Matter 与文件名）
npm run new -- "文章标题"

# 重新生成整站
npm run build

# 构建并启动本地预览：http://127.0.0.1:3000
npm run dev
```

> 端口被占用时可以指定：`set PORT=4000 && npm run dev`（PowerShell 用 `$env:PORT=4000; npm run dev`）。

## 写作说明

1. 用 `npm run new -- "标题"` 在 `content/posts/` 下生成 `.md` 文件，或在编辑器里手动新建；
2. 填写 Front Matter：

```markdown
---
title: 文章标题
date: 2027-01-01
tags: [随笔, 技术]
summary: 显示在列表和搜索里的一句话摘要。
---

正文……
```

3. 运行 `npm run build`（或 `npm run dev` 边写边看）；
4. 提交并推送，GitHub Pages 会自动更新。

语法速查见文章《Markdown 写作指南》，或直接看 `content/posts/markdown-guide.md`。

## 自定义

- **站点信息**：修改 `site.config.mjs` 中的标题、简介、GitHub 链接、每页文章数等；
- **配色与字体**：修改 `assets/css/style.css` 顶部的 CSS 变量（`:root` 与 `[data-theme="dark"]`）；
- **导航菜单**：修改 `scripts/build.mjs` 中的 `NAV` 数组；
- **关于页**：直接编辑 `content/about.md`。

## 部署

仓库已启用 GitHub Pages，直接从 `main` 分支根目录发布，无需 GitHub Actions 或额外配置。每次 `git push` 后等待 Actions 完成即可生效。

## 许可

内容版权归作者所有，代码可自由参考。

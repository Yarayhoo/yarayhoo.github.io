---
title: 这个博客是怎么搭起来的
date: 2026-12-20
tags: [建站, 技术]
summary: 不用框架、不装依赖，一个 Node 脚本把 Markdown 变成整站静态页面，再交给 GitHub Pages 托管。
---

很多人搭博客的第一反应是装一个框架，然后被依赖、构建、主题配置折腾得没了写作的兴致。我想要的更简单：**一个文件夹，一堆 Markdown，一条命令。**

## 整体思路

站点全部由仓库里的一个 Node 脚本生成，没有第三方依赖：

```text
content/posts/*.md  ──►  scripts/build.mjs  ──►  静态 HTML / RSS / 搜索索引
                                                   │
                                                   ▼
                                             GitHub Pages
```

具体做了这几件事：

1. 读取 `content/posts/` 下的 Markdown 文件，解析开头的 Front Matter；
2. 把正文渲染成 HTML，同时收集二级、三级标题作为文章目录；
3. 生成首页（带分页）、文章页、归档页、标签页、关于页、搜索页和 404；
4. 输出 `feed.xml`、`sitemap.xml`、`search.json` 与 `robots.txt`；
5. 所有生成结果直接提交进仓库，GitHub Pages 原样托管即可。

## 目录结构

```text
.
├── content/
│   ├── about.md            # 关于页内容
│   └── posts/              # 所有文章
├── scripts/
│   ├── build.mjs           # 生成脚本
│   ├── new-post.mjs        # 新建文章
│   ├── serve.mjs           # 本地预览服务器
│   └── lib/markdown.mjs    # Markdown 渲染
├── assets/                 # 样式、脚本、图标
├── site.config.mjs         # 站点配置
└── package.json
```

## 三条命令

日常写作只需要记住三条命令：

| 命令 | 作用 |
| --- | --- |
| `npm run new -- "文章标题"` | 新建一篇文章并写入 Front Matter |
| `npm run build` | 重新生成整站 |
| `npm run dev` | 本地构建并启动预览服务器 |

> 小提示：`npm run dev` 默认监听 `http://localhost:3000`，如果端口被占用，可以用 `set PORT=4000` 换一个。

## 为什么选择静态生成

- **快**：没有数据库查询，页面是纯 HTML，首屏几乎是瞬时的；
- **稳**：没有运行时依赖，不存在“昨天还能跑今天挂了”的问题；
- **省心**：生成的页面就在仓库里，GitHub Pages 不需要任何特殊的构建配置；
- **可迁移**：Markdown 是纯文本，哪天想换工具，内容一行都不用改。

## 还能再加点什么

博客的骨架已经有了，后面可以慢慢添砖加瓦：评论系统、图片压缩、文章置顶、阅读量统计，或者干脆换一套自己喜欢的配色。

不过在那之前，先写满十篇文章，大概比十次重构都更重要。

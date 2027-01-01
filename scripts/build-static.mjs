/**
 * 生成 GitHub Pages 只读静态镜像（docs/）
 * 数据来源：content/posts/*.md 与 content/about.md
 * 运行：node scripts/build-static.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseFrontMatter,
  renderMarkdown,
  toPlainText,
  escapeHtml,
} from '../assets/js/markdown.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');

const SITE_URL = 'https://yarayhoo.github.io';
const LIVE_URL = 'https://yarayhoo-blog.app.workbuddy.host/?sharecode=C6YL7SVMAV';
const SITE = {
  title: 'Yarayhoo',
  tagline: '写代码，也写字。',
  author: 'Yarayhoo',
  description: 'Yarayhoo 的个人博客，记录技术、阅读与生活里值得留下的思考。',
};

/* ------------------------------ 工具 ------------------------------ */

function parseDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return new Date(Date.UTC(2020, 0, 1));
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatDate(date) {
  return `${date.getUTCFullYear()} 年 ${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日`;
}

function isoDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function readingTime(text) {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 400 + words / 220));
}

function rewriteLinks(html) {
  return html
    .replace(/href="\/posts\/([^"/]+)\/?"/g, 'href="/posts/$1.html"')
    .replace(/href="\/archives\/"/g, 'href="/archives.html"')
    .replace(/href="\/tags\/"/g, 'href="/tags.html"')
    .replace(/href="\/about\/"/g, 'href="/about.html"')
    .replace(/href="#\/"/g, 'href="/index.html"')
    .replace(/href="#\/about"/g, 'href="/about.html"');
}

/* ------------------------------ 数据 ------------------------------ */

function loadPosts() {
  const files = fs.existsSync(POSTS_DIR)
    ? fs.readdirSync(POSTS_DIR).filter((file) => file.endsWith('.md'))
    : [];
  const posts = files.map((file) => {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { data, content } = parseFrontMatter(raw);
    const slug = file.replace(/\.md$/i, '');
    const date = parseDate(data.date);
    const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [];
    const plain = toPlainText(content);
    const summary =
      data.summary || (plain.length > 100 ? `${plain.slice(0, 100)}…` : plain);
    const rendered = renderMarkdown(content);
    return {
      slug,
      title: String(data.title || slug),
      date,
      dateIso: isoDate(date),
      dateText: formatDate(date),
      year: String(date.getUTCFullYear()),
      tags,
      summary,
      plain,
      minutes: readingTime(plain),
      html: rewriteLinks(rendered.html),
    };
  });
  posts.sort((a, b) => b.date - a.date || a.title.localeCompare(b.title, 'zh'));
  return posts;
}

const posts = loadPosts();

function collectTags(list) {
  const map = new Map();
  list.forEach((post) => {
    post.tags.forEach((tag) => {
      if (!map.has(tag)) map.set(tag, []);
      map.get(tag).push(post);
    });
  });
  return [...map.entries()]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh'))
    .map(([name, items]) => ({ name, posts: items }));
}

const tags = collectTags(posts);

/* ------------------------------ 布局 ------------------------------ */

const ICONS = {
  sun: '<svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
};

const NAV = [
  { key: 'home', label: '首页', href: '/index.html' },
  { key: 'archives', label: '归档', href: '/archives.html' },
  { key: 'tags', label: '标签', href: '/tags.html' },
  { key: 'about', label: '关于', href: '/about.html' },
];

function bannerHtml() {
  return `<div class="container"><div class="mirror-banner">
    <span><strong>只读静态镜像</strong>：这是 <strong>yarayhoo.github.io</strong> 上的静态版本；登录、在线发文章和评论请前往交互版。</span>
    <a class="btn btn-primary btn-sm" href="${LIVE_URL}">前往交互版 →</a>
  </div></div>`;
}

function layout({ title = '', description = SITE.description, canonical = '/', content, active = '' }) {
  const fullTitle = title ? `${title} · ${SITE.title}` : `${SITE.title} · ${SITE.tagline}`;
  const navHtml = NAV.map(
    (item) =>
      `<a href="${item.href}"${item.key === active ? ' class="is-active" aria-current="page"' : ''}>${item.label}</a>`
  ).join('\n        ');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(SITE.author)}">
  <link rel="canonical" href="${SITE_URL}${canonical}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE_URL}${canonical}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE.title)}" href="/feed.xml">
  <link rel="stylesheet" href="/assets/style.css">
  <link rel="stylesheet" href="/assets/mirror.css">
  <script>
    (function () {
      try {
        var saved = localStorage.getItem('theme');
        var theme = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        document.documentElement.setAttribute('data-theme', theme);
      } catch (e) {
        document.documentElement.setAttribute('data-theme', 'light');
      }
    })();
  </script>
</head>
<body>
  <a class="skip-link" href="#main">跳到主要内容</a>
  <header class="site-header" id="site-header">
    <div class="container header-inner">
      <a class="brand" href="/index.html" aria-label="${escapeHtml(SITE.title)} 首页">
        <span class="brand-mark" aria-hidden="true">Y</span>
        <span class="brand-text">${escapeHtml(SITE.title)}</span>
      </a>
      <nav class="site-nav" id="site-nav" aria-label="主导航">
        ${navHtml}
        <a class="mirror-mobile-login" href="${LIVE_URL}">登录 / 互动 →</a>
      </nav>
      <div class="header-actions">
        <a class="btn btn-primary btn-sm header-write" href="${LIVE_URL}">登录 / 互动</a>
        <button class="icon-btn theme-toggle" id="theme-toggle" type="button" aria-label="切换深浅色主题" title="切换深浅色主题">${ICONS.sun}${ICONS.moon}</button>
        <button class="icon-btn nav-toggle" id="nav-toggle" type="button" aria-label="打开导航菜单" aria-expanded="false" aria-controls="site-nav">${ICONS.menu}</button>
      </div>
    </div>
  </header>
  <main id="main" class="site-main">
    ${bannerHtml()}
    ${content}
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <p>© ${new Date().getFullYear()} ${escapeHtml(SITE.author)} · ${escapeHtml(SITE.tagline)} · 只读静态镜像</p>
      <div class="footer-links">
        <a href="/archives.html">归档</a>
        <a href="/tags.html">标签</a>
        <a href="/about.html">关于</a>
        <a href="/feed.xml">RSS</a>
        <a href="${LIVE_URL}">交互版</a>
      </div>
    </div>
  </footer>
  <script src="/assets/mirror.js" defer></script>
</body>
</html>
`;
}

/* ------------------------------ 组件 ------------------------------ */

function tagLinksHtml(post) {
  if (!post.tags.length) return '';
  return `<ul class="tag-list">${post.tags
    .map(
      (tag) =>
        `<li><a class="tag" href="/index.html?tag=${encodeURIComponent(tag)}">#${escapeHtml(tag)}</a></li>`
    )
    .join('')}</ul>`;
}

function postCardHtml(post) {
  const tagsAttr = escapeHtml(post.tags.join('|'));
  const tagLinks = tagLinksHtml(post);
  return `<article class="post-card" data-tags="${tagsAttr}">
    <div class="post-card-meta">
      <span class="avatar avatar-xs avatar-fallback" aria-hidden="true">Y</span>
      <span>${escapeHtml(SITE.author)}</span>
      <span class="dot" aria-hidden="true">·</span>
      <time datetime="${post.dateIso}">${post.dateText}</time>
      <span class="dot" aria-hidden="true">·</span>
      <span>${post.minutes} 分钟阅读</span>
    </div>
    <h2 class="post-card-title"><a href="/posts/${encodeURIComponent(post.slug)}.html">${escapeHtml(post.title)}</a></h2>
    <p class="post-card-summary">${escapeHtml(post.summary)}</p>
    <div class="post-card-footer">
      ${tagLinks || '<span></span>'}
      <a class="comment-link" href="${LIVE_URL}">前往评论 →</a>
    </div>
  </article>`;
}

/* ------------------------------ 页面 ------------------------------ */

function buildIndex() {
  const tagChips = [
    '<button type="button" class="chip is-active" data-tag-filter="">全部</button>',
    ...tags.map(
      (tag) =>
        `<button type="button" class="chip" data-tag-filter="${escapeHtml(tag.name)}">#${escapeHtml(tag.name)}<span>${tag.posts.length}</span></button>`
    ),
  ].join('');

  const content = `
    <section class="hero">
      <div class="container hero-inner">
        <p class="hero-eyebrow">${escapeHtml(SITE.tagline)}</p>
        <h1 class="hero-title">你好，我是 ${escapeHtml(SITE.author)}</h1>
        <p class="hero-desc">${escapeHtml(SITE.description)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${LIVE_URL}">登录 / 发表评论</a>
          <a class="btn" href="/about.html">关于本站</a>
        </div>
      </div>
    </section>
    <section class="container section">
      <div class="section-head">
        <h2 class="section-title">最新文章</h2>
        <span class="section-count" id="mirror-count">共 ${posts.length} 篇</span>
      </div>
      <div class="home-toolbar">
        <div class="search-box">
          ${ICONS.search}
          <label class="sr-only" for="mirror-search">搜索文章</label>
          <input id="mirror-search" class="search-input" type="search" placeholder="搜索标题、标签或摘要…" autocomplete="off" spellcheck="false">
        </div>
        <div class="tag-filter" role="group" aria-label="按标签筛选">${tagChips}</div>
      </div>
      <div id="mirror-list">${posts.map(postCardHtml).join('\n')}</div>
      <div class="empty-state" id="mirror-empty" hidden><p>没有找到匹配的文章。</p></div>
      ${
        posts.length === 0
          ? '<div class="empty-state"><p>还没有文章。</p></div>'
          : ''
      }
    </section>`;

  return layout({
    title: '',
    canonical: '/',
    content,
    active: 'home',
  });
}

function buildPostPage(post, index) {
  const newer = posts[index - 1];
  const older = posts[index + 1];
  const pagerParts = [];
  if (older) {
    pagerParts.push(
      `<a href="/posts/${encodeURIComponent(older.slug)}.html">← 上一篇：${escapeHtml(older.title)}</a>`
    );
  } else {
    pagerParts.push('<span></span>');
  }
  if (newer) {
    pagerParts.push(
      `<a href="/posts/${encodeURIComponent(newer.slug)}.html">下一篇：${escapeHtml(newer.title)} →</a>`
    );
  }

  const content = `<article class="post container">
    <header class="post-header">
      <a class="back-link" href="/index.html">← 返回文章列表</a>
      <div class="post-meta">
        <span class="avatar avatar-xs avatar-fallback" aria-hidden="true">Y</span>
        <span>${escapeHtml(SITE.author)}</span>
        <span class="dot" aria-hidden="true">·</span>
        <time datetime="${post.dateIso}">${post.dateText}</time>
        <span class="dot" aria-hidden="true">·</span>
        <span>${post.minutes} 分钟阅读</span>
      </div>
      <h1 class="post-title">${escapeHtml(post.title)}</h1>
      ${post.summary ? `<p class="post-subtitle">${escapeHtml(post.summary)}</p>` : ''}
      <div class="post-header-foot">${tagLinksHtml(post) || '<span></span>'}</div>
    </header>
    <div class="post-body">
      <div class="post-content">${post.html}</div>
    </div>
    <div class="mirror-cta">
      <div>
        <h2>想留言，或者自己写一篇？</h2>
        <p>评论、在线写作与账号登录在交互版中进行。</p>
      </div>
      <a class="btn btn-primary" href="${LIVE_URL}">前往交互版 →</a>
    </div>
    <nav class="mirror-pager" aria-label="前后文章">${pagerParts.join('')}</nav>
  </article>`;

  return layout({
    title: post.title,
    description: post.summary,
    canonical: `/posts/${encodeURIComponent(post.slug)}.html`,
    content,
    active: 'home',
  });
}

function buildArchives() {
  const groups = new Map();
  posts.forEach((post) => {
    if (!groups.has(post.year)) groups.set(post.year, []);
    groups.get(post.year).push(post);
  });
  const years = [...groups.keys()].sort((a, b) => Number(b) - Number(a));

  const body = years
    .map(
      (year) => `<h2 class="year-title">${year}<span>${groups.get(year).length} 篇</span></h2>
      <ul class="mirror-list">
        ${groups
          .get(year)
          .map(
            (post) =>
              `<li><time datetime="${post.dateIso}">${post.dateIso.slice(5)}</time><a href="/posts/${encodeURIComponent(post.slug)}.html">${escapeHtml(post.title)}</a></li>`
          )
          .join('\n        ')}
      </ul>`
    )
    .join('\n');

  const content = `<header class="page-head container">
      <p class="eyebrow">ARCHIVES</p>
      <h1 class="page-title">归档</h1>
      <p class="page-desc">共 ${posts.length} 篇文章，按时间倒序排列。</p>
    </header>
    <section class="container section"><div style="max-width:780px">${body}</div></section>`;

  return layout({
    title: '归档',
    description: `${SITE.title} 的全部文章归档`,
    canonical: '/archives.html',
    content,
    active: 'archives',
  });
}

function buildTags() {
  const body = tags
    .map(
      (tag) => `<section class="tag-section">
        <h2>#${escapeHtml(tag.name)}<span>${tag.posts.length} 篇</span></h2>
        <ul class="mirror-list">
          ${tag.posts
            .map(
              (post) =>
                `<li><time datetime="${post.dateIso}">${post.dateIso}</time><a href="/posts/${encodeURIComponent(post.slug)}.html">${escapeHtml(post.title)}</a></li>`
            )
            .join('\n          ')}
        </ul>
      </section>`
    )
    .join('\n');

  const content = `<header class="page-head container">
      <p class="eyebrow">TAGS</p>
      <h1 class="page-title">标签</h1>
      <p class="page-desc">共 ${tags.length} 个标签。</p>
    </header>
    <section class="container section"><div style="max-width:780px">${body}</div></section>`;

  return layout({
    title: '标签',
    description: `${SITE.title} 的文章标签`,
    canonical: '/tags.html',
    content,
    active: 'tags',
  });
}

function buildAbout() {
  let html = '<p>这里是 Yarayhoo 的个人博客。</p>';
  const aboutPath = path.join(ROOT, 'content', 'about.md');
  if (fs.existsSync(aboutPath)) {
    const raw = fs.readFileSync(aboutPath, 'utf8');
    const { content } = parseFrontMatter(raw);
    html = rewriteLinks(renderMarkdown(content).html);
  }
  const content = `<header class="page-head container">
      <p class="eyebrow">ABOUT</p>
      <h1 class="page-title">关于我</h1>
      <p class="page-desc">关于这个博客，以及写它的人。</p>
    </header>
    <section class="container section"><div class="prose">${html}</div></section>`;

  return layout({
    title: '关于',
    description: `关于 ${SITE.author}`,
    canonical: '/about.html',
    content,
    active: 'about',
  });
}

function build404() {
  const content = `<section class="container narrow section">
    <div class="not-found">
      <p class="not-found-code">404</p>
      <h1 class="not-found-title">页面走丢了</h1>
      <p class="not-found-desc">你访问的内容不存在，或者已经被删除。</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/index.html">回到首页</a>
        <a class="btn" href="${LIVE_URL}">前往交互版</a>
      </div>
    </div>
  </section>`;
  return layout({
    title: '页面不存在',
    description: '404 - 页面不存在',
    canonical: '/404.html',
    content,
  });
}

function buildFeed() {
  const items = posts
    .map((post) => {
      const url = `${SITE_URL}/posts/${encodeURIComponent(post.slug)}.html`;
      return `    <item>
      <title>${escapeHtml(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${post.date.toUTCString()}</pubDate>
      <description><![CDATA[${post.summary.replace(/]]>/g, ']]]]><![CDATA[>')}]]></description>
    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeHtml(SITE.title)}</title>
    <link>${SITE_URL}/</link>
    <description>${escapeHtml(SITE.description)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${(posts[0]?.date || new Date()).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

function buildSitemap() {
  const paths = ['/index.html', '/archives.html', '/tags.html', '/about.html'];
  posts.forEach((post) => paths.push(`/posts/${encodeURIComponent(post.slug)}.html`));
  const urls = paths
    .map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

/* ------------------------------ 输出 ------------------------------ */

function write(relPath, content) {
  const target = path.join(DOCS, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
}

fs.rmSync(DOCS, { recursive: true, force: true });
fs.mkdirSync(path.join(DOCS, 'assets'), { recursive: true });
fs.mkdirSync(path.join(DOCS, 'posts'), { recursive: true });

write('index.html', buildIndex());
posts.forEach((post, index) => write(`posts/${post.slug}.html`, buildPostPage(post, index)));
write('archives.html', buildArchives());
write('tags.html', buildTags());
write('about.html', buildAbout());
write('404.html', build404());
write('feed.xml', buildFeed());
write('sitemap.xml', buildSitemap());
write('.nojekyll', '');
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

fs.copyFileSync(path.join(ROOT, 'assets', 'css', 'style.css'), path.join(DOCS, 'assets', 'style.css'));
fs.copyFileSync(path.join(ROOT, 'scripts', 'mirror.css'), path.join(DOCS, 'assets', 'mirror.css'));
fs.copyFileSync(path.join(ROOT, 'scripts', 'mirror.js'), path.join(DOCS, 'assets', 'mirror.js'));
fs.copyFileSync(path.join(ROOT, 'assets', 'favicon.svg'), path.join(DOCS, 'assets', 'favicon.svg'));

console.log(`静态镜像已生成：${posts.length} 篇文章 / ${tags.length} 个标签 -> docs/`);

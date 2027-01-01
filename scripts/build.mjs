/**
 * 静态博客生成器（零依赖）
 * 运行：npm run build
 * 读取 content/posts/*.md 与 content/about.md，输出整站静态页面到仓库根目录。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import site from '../site.config.mjs';
import {
  parseFrontMatter,
  renderMarkdown,
  toPlainText,
  escapeHtml,
  slugify,
} from './lib/markdown.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');

/** 由本脚本生成的产物（构建前会先清理，避免残留旧文章） */
const GENERATED = [
  'index.html',
  '404.html',
  'archives',
  'tags',
  'posts',
  'page',
  'search',
  'about',
  'feed.xml',
  'sitemap.xml',
  'search.json',
  'robots.txt',
];

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, '0');

function parseDate(value) {
  const m = String(value || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return new Date(Date.UTC(2020, 0, 1));
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function fmtDate(date, style = 'long') {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  if (style === 'iso') return `${y}-${pad(m)}-${pad(d)}`;
  if (style === 'short') return `${pad(m)}-${pad(d)}`;
  return `${y} 年 ${m} 月 ${d} 日`;
}

function readingTime(plain) {
  const cjk = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (plain.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 400 + words / 220));
}

function writeFile(relPath, content) {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

/* ------------------------------------------------------------------ */
/* 图标与导航                                                          */
/* ------------------------------------------------------------------ */

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  sun: '<svg class="icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg class="icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
};

const NAV = [
  { key: 'home', label: '首页', href: '/' },
  { key: 'archives', label: '归档', href: '/archives/' },
  { key: 'tags', label: '标签', href: '/tags/' },
  { key: 'about', label: '关于', href: '/about/' },
  { key: 'search', label: '搜索', href: '/search/' },
];

/* ------------------------------------------------------------------ */
/* 数据加载                                                            */
/* ------------------------------------------------------------------ */

const tagMap = new Map(); // name -> { name, slug, url, posts: [] }
const usedTagSlugs = new Set();

function registerTag(name) {
  if (!tagMap.has(name)) {
    const base = slugify(name);
    let slug = base;
    let n = 2;
    while (usedTagSlugs.has(slug)) slug = `${base}-${n++}`;
    usedTagSlugs.add(slug);
    tagMap.set(name, { name, slug, url: `/tags/${encodeURIComponent(slug)}/`, posts: [] });
  }
  return tagMap.get(name);
}

function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => /\.md$/i.test(f))
    .sort();

  const posts = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { data, content } = parseFrontMatter(raw);
    if (data.draft === true && process.env.INCLUDE_DRAFTS !== '1') continue;

    const slug = file.replace(/\.md$/i, '');
    const date = parseDate(data.date);
    const title = String(data.title || slug);
    const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [];
    const plain = toPlainText(content);
    const summary = String(
      data.summary || (plain.length > 96 ? `${plain.slice(0, 96)}…` : plain)
    );
    const { html, headings } = renderMarkdown(content);

    const tagRefs = tags.map((name) => registerTag(String(name).trim())).filter(Boolean);

    const post = {
      file,
      slug,
      title,
      date,
      summary,
      tags,
      tagRefs,
      html,
      headings,
      plain,
      iso: fmtDate(date, 'iso'),
      dateText: fmtDate(date),
      shortDate: fmtDate(date, 'short'),
      year: String(date.getUTCFullYear()),
      url: `/posts/${encodeURIComponent(slug)}/`,
      readingTime: readingTime(plain),
    };
    tagRefs.forEach((tag) => tag.posts.push(post));
    posts.push(post);
  }

  posts.sort((a, b) => b.date - a.date || a.title.localeCompare(b.title, 'zh'));
  return posts;
}

const posts = loadPosts();
const tags = [...tagMap.values()].sort(
  (a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name, 'zh')
);
const totalPages = Math.max(1, Math.ceil(posts.length / site.postsPerPage));
const today = fmtDate(new Date(), 'iso');

/* ------------------------------------------------------------------ */
/* 布局                                                                */
/* ------------------------------------------------------------------ */

function renderPage({
  title = '',
  description = site.description,
  canonical = '/',
  content,
  active = '',
  bodyClass = '',
  isPost = false,
  ogType = 'website',
  extraHead = '',
}) {
  const fullTitle = title ? `${title} · ${site.title}` : `${site.title} · ${site.tagline}`;
  const desc = description || site.description;
  const nav = NAV.map(
    (item) =>
      `<a href="${item.href}"${item.key === active ? ' class="is-active" aria-current="page"' : ''}>${item.label}</a>`
  ).join('\n        ');

  return `<!doctype html>
<html lang="${site.locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <meta name="author" content="${escapeHtml(site.author)}">
  <link rel="canonical" href="${site.url}${canonical}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:url" content="${site.url}${canonical}">
  <meta property="og:site_name" content="${escapeHtml(site.title)}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.title)}" href="/feed.xml">
  <link rel="stylesheet" href="/assets/css/style.css">
  <script>(function(){try{var t=localStorage.getItem('theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){document.documentElement.setAttribute('data-theme','light')}})();</script>
${extraHead}
</head>
<body class="${bodyClass}">
  <a class="skip-link" href="#main">跳到正文</a>
  ${isPost ? '<div class="reading-progress" aria-hidden="true"><span id="reading-progress"></span></div>' : ''}
  <header class="site-header" id="top">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="${escapeHtml(site.title)} 首页">
        <span class="brand-mark" aria-hidden="true">Y</span>
        <span class="brand-text">${escapeHtml(site.title)}</span>
      </a>
      <nav class="site-nav" id="site-nav" aria-label="主导航">
        ${nav}
      </nav>
      <div class="header-actions">
        <button class="icon-btn theme-toggle" id="theme-toggle" type="button" aria-label="切换深浅色主题" title="切换深浅色主题">${ICONS.sun}${ICONS.moon}</button>
        <button class="icon-btn nav-toggle" id="nav-toggle" type="button" aria-label="打开导航菜单" aria-expanded="false" aria-controls="site-nav">${ICONS.menu}</button>
      </div>
    </div>
  </header>

  <main id="main" class="site-main">
${content}
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <p>© ${new Date().getFullYear()} ${escapeHtml(site.author)} · ${escapeHtml(site.tagline)}</p>
      <div class="footer-links">
        <a href="/feed.xml">RSS</a>
        <a href="${site.github}" target="_blank" rel="noopener noreferrer">GitHub</a>
        <a href="/about/">关于</a>
      </div>
    </div>
  </footer>

  <script src="/assets/js/main.js" defer></script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ */
/* 组件                                                                */
/* ------------------------------------------------------------------ */

function renderPostCard(post) {
  const tagsHtml = post.tagRefs.length
    ? `<ul class="post-card-tags">${post.tagRefs
        .map((t) => `<li><a class="tag" href="${t.url}">#${escapeHtml(t.name)}</a></li>`)
        .join('')}</ul>`
    : '';
  return `        <article class="post-card">
          <div class="post-card-meta">
            <time datetime="${post.iso}">${post.dateText}</time>
            <span aria-hidden="true">·</span>
            <span>${post.readingTime} 分钟阅读</span>
          </div>
          <h2 class="post-card-title"><a href="${post.url}">${escapeHtml(post.title)}</a></h2>
          <p class="post-card-summary">${escapeHtml(post.summary)}</p>
          ${tagsHtml}
        </article>`;
}

function renderPagination(page, total) {
  if (total <= 1) return '';
  const href = (n) => (n === 1 ? '/' : `/page/${n}/`);
  const parts = [];
  if (page > 1) {
    parts.push(`<a class="page-link page-prev" href="${href(page - 1)}" rel="prev">← 上一页</a>`);
  }
  for (let n = 1; n <= total; n++) {
    parts.push(
      n === page
        ? `<span class="page-link is-current" aria-current="page">${n}</span>`
        : `<a class="page-link" href="${href(n)}">${n}</a>`
    );
  }
  if (page < total) {
    parts.push(`<a class="page-link page-next" href="${href(page + 1)}" rel="next">下一页 →</a>`);
  }
  return `      <nav class="pagination" aria-label="分页">
        ${parts.join('\n        ')}
      </nav>`;
}

/* ------------------------------------------------------------------ */
/* 首页                                                                */
/* ------------------------------------------------------------------ */

function renderHome(page) {
  const start = (page - 1) * site.postsPerPage;
  const items = posts.slice(start, start + site.postsPerPage);

  const hero =
    page === 1
      ? `
      <section class="hero">
        <div class="container hero-inner">
          <p class="hero-eyebrow">${escapeHtml(site.tagline)}</p>
          <h1 class="hero-title">你好，我是 ${escapeHtml(site.author)}</h1>
          <p class="hero-desc">${escapeHtml(site.description)}</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#latest">开始阅读</a>
            <a class="btn" href="/about/">关于我</a>
          </div>
        </div>
      </section>`
      : '';

  const head =
    page === 1
      ? `<div class="section-head">
          <h2 class="section-title" id="latest">最新文章</h2>
          <span class="section-count">共 ${posts.length} 篇</span>
        </div>`
      : `<div class="section-head">
          <h1 class="section-title">第 ${page} 页</h1>
          <span class="section-count">共 ${posts.length} 篇</span>
        </div>`;

  const list = items.length
    ? items.map(renderPostCard).join('\n')
    : '        <p class="empty-state">还没有文章，去 <code>content/posts/</code> 写下第一篇吧。</p>';

  return `
${hero}
    <section class="container section">
      ${head}
      <div class="post-list">
${list}
      </div>
${renderPagination(page, totalPages)}
    </section>`;
}

/* ------------------------------------------------------------------ */
/* 文章页                                                              */
/* ------------------------------------------------------------------ */

function renderPostPage(post, newer, older) {
  const tocHtml = post.headings.length
    ? `        <aside class="post-toc" aria-label="文章目录">
          <p class="toc-title">目录</p>
          <nav>
            <ul>
${post.headings
  .map(
    (h) =>
      `              <li class="toc-l${h.level}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`
  )
  .join('\n')}
            </ul>
          </nav>
        </aside>`
    : '';

  const tagsHtml = post.tagRefs.length
    ? `<ul class="post-tags">${post.tagRefs
        .map((t) => `<li><a class="tag" href="${t.url}">#${escapeHtml(t.name)}</a></li>`)
        .join('')}</ul>`
    : '';

  const pager = `      <nav class="post-pager" aria-label="前后文章">
        ${
          older
            ? `<a class="pager-item pager-older" href="${older.url}"><span class="pager-label">← 上一篇</span><span class="pager-title">${escapeHtml(older.title)}</span></a>`
            : '<span></span>'
        }
        ${
          newer
            ? `<a class="pager-item pager-newer" href="${newer.url}"><span class="pager-label">下一篇 →</span><span class="pager-title">${escapeHtml(newer.title)}</span></a>`
            : '<span></span>'
        }
      </nav>`;

  const content = `
    <article class="post container">
      <header class="post-header">
        <div class="post-meta">
          <time datetime="${post.iso}">${post.dateText}</time>
          <span aria-hidden="true">·</span>
          <span>${post.readingTime} 分钟阅读</span>
        </div>
        <h1 class="post-title">${escapeHtml(post.title)}</h1>
        ${post.summary ? `<p class="post-subtitle">${escapeHtml(post.summary)}</p>` : ''}
        ${tagsHtml}
      </header>

      <div class="post-body${post.headings.length ? ' has-toc' : ''}">
        <div class="post-content">
${post.html}
        </div>
${tocHtml}
      </div>

${pager}
    </article>`;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.summary,
    datePublished: post.iso,
    author: { '@type': 'Person', name: site.author },
    mainEntityOfPage: `${site.url}${post.url}`,
  });

  return {
    content,
    extraHead: `  <script type="application/ld+json">${jsonLd}</script>`,
  };
}

/* ------------------------------------------------------------------ */
/* 归档 / 标签 / 关于 / 搜索 / 404                                     */
/* ------------------------------------------------------------------ */

function renderArchivesPage() {
  const groups = new Map();
  for (const post of posts) {
    if (!groups.has(post.year)) groups.set(post.year, []);
    groups.get(post.year).push(post);
  }
  const years = [...groups.keys()].sort((a, b) => Number(b) - Number(a));

  const body = years
    .map(
      (year) => `      <section class="archive-year">
        <h2 class="archive-year-title">${year}<span>${groups.get(year).length} 篇</span></h2>
        <ul class="archive-list">
${groups
  .get(year)
  .map(
    (p) =>
      `          <li><time datetime="${p.iso}">${p.shortDate}</time><a href="${p.url}">${escapeHtml(p.title)}</a></li>`
  )
  .join('\n')}
        </ul>
      </section>`
    )
    .join('\n');

  return `
    <header class="page-head container">
      <p class="eyebrow">Archives</p>
      <h1 class="page-title">归档</h1>
      <p class="page-desc">共 ${posts.length} 篇文章，按时间倒序排列。</p>
    </header>
    <section class="container section archive-body">
${body || '      <p class="empty-state">暂无文章。</p>'}
    </section>`;
}

function renderTagsPage() {
  return `
    <header class="page-head container">
      <p class="eyebrow">Tags</p>
      <h1 class="page-title">标签</h1>
      <p class="page-desc">共 ${tags.length} 个标签，点击查看相关文章。</p>
    </header>
    <section class="container section">
      <div class="tag-cloud">
${tags
  .map(
    (t) =>
      `        <a class="tag tag-cloud-item" href="${t.url}">#${escapeHtml(t.name)}<span class="tag-count">${t.posts.length}</span></a>`
  )
  .join('\n')}
      </div>
    </section>`;
}

function renderTagPage(tag) {
  return `
    <header class="page-head container">
      <p class="eyebrow">Tag</p>
      <h1 class="page-title">#${escapeHtml(tag.name)}</h1>
      <p class="page-desc">共 ${tag.posts.length} 篇相关文章</p>
    </header>
    <section class="container section">
      <div class="post-list">
${tag.posts.map(renderPostCard).join('\n')}
      </div>
      <p class="back-link"><a href="/tags/">← 返回全部标签</a></p>
    </section>`;
}

function renderAboutPage() {
  const raw = fs.readFileSync(path.join(ROOT, 'content', 'about.md'), 'utf8');
  const { data, content } = parseFrontMatter(raw);
  const { html } = renderMarkdown(content);
  return `
    <header class="page-head container">
      <p class="eyebrow">About</p>
      <h1 class="page-title">${escapeHtml(data.title || '关于')}</h1>
    </header>
    <section class="container section">
      <div class="prose">
${html}
      </div>
    </section>`;
}

function renderSearchPage() {
  return `
    <header class="page-head container">
      <p class="eyebrow">Search</p>
      <h1 class="page-title">搜索</h1>
      <p class="page-desc">在 ${posts.length} 篇文章的标题、摘要与正文中查找关键词。</p>
    </header>
    <section class="container section" data-search-page>
      <form class="search-form" id="search-form" role="search">
        ${ICONS.search}
        <label class="sr-only" for="search-input">搜索关键词</label>
        <input id="search-input" class="search-input" type="search" name="q" placeholder="输入关键词，例如：Markdown、建站、阅读…" autocomplete="off" spellcheck="false">
      </form>
      <p class="search-status" id="search-status" aria-live="polite"></p>
      <div class="search-results" id="search-results"></div>
    </section>`;
}

function render404Page() {
  return `
    <section class="container section not-found">
      <p class="not-found-code">404</p>
      <h1 class="not-found-title">页面走丢了</h1>
      <p class="not-found-desc">你访问的页面不存在，或者已经被移动到别处。可以回首页看看最新文章。</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/">回到首页</a>
        <a class="btn" href="/archives/">浏览归档</a>
      </div>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* 订阅与索引                                                          */
/* ------------------------------------------------------------------ */

function buildFeed() {
  const items = posts
    .slice(0, 20)
    .map((post) => {
      const desc = post.summary.replace(/]]>/g, ']]]]><![CDATA[>');
      return `    <item>
      <title>${escapeHtml(post.title)}</title>
      <link>${site.url}${post.url}</link>
      <guid isPermaLink="true">${site.url}${post.url}</guid>
      <pubDate>${post.date.toUTCString()}</pubDate>
      <description><![CDATA[${desc}]]></description>
    </item>`;
    })
    .join('\n');

  const lastBuild = posts.length ? posts[0].date.toUTCString() : new Date().toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeHtml(site.title)}</title>
    <link>${site.url}/</link>
    <description>${escapeHtml(site.description)}</description>
    <language>${site.locale}</language>
    <atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${lastBuild}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

function buildSitemap() {
  const entries = [];
  const add = (loc, lastmod = today) => entries.push({ loc, lastmod });

  add('/');
  for (let n = 2; n <= totalPages; n++) add(`/page/${n}/`);
  add('/archives/');
  add('/tags/');
  add('/about/');
  add('/search/');
  for (const post of posts) add(post.url, post.iso);
  for (const tag of tags) add(tag.url);

  const urls = entries
    .map(
      (e) => `  <url>
    <loc>${site.url}${e.loc}</loc>
    <lastmod>${e.lastmod}</lastmod>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function buildSearchIndex() {
  return JSON.stringify(
    posts.map((post) => ({
      title: post.title,
      url: post.url,
      date: post.iso,
      tags: post.tags,
      summary: post.summary,
      content: post.plain.slice(0, 4000),
    }))
  );
}

/* ------------------------------------------------------------------ */
/* 输出                                                                */
/* ------------------------------------------------------------------ */

function clean() {
  for (const rel of GENERATED) {
    fs.rmSync(path.join(ROOT, rel), { recursive: true, force: true });
  }
}

function build() {
  clean();

  // 首页与分页
  for (let page = 1; page <= totalPages; page++) {
    const canonical = page === 1 ? '/' : `/page/${page}/`;
    const html = renderPage({
      title: page === 1 ? '' : `第 ${page} 页`,
      canonical,
      content: renderHome(page),
      active: 'home',
    });
    writeFile(page === 1 ? 'index.html' : `page/${page}/index.html`, html);
  }

  // 文章页
  posts.forEach((post, index) => {
    // 列表按时间倒序：index-1 更新，index+1 更旧
    const { content, extraHead } = renderPostPage(post, posts[index - 1], posts[index + 1]);
    const html = renderPage({
      title: post.title,
      description: post.summary,
      canonical: post.url,
      content,
      active: 'home',
      bodyClass: 'page-post',
      isPost: true,
      ogType: 'article',
      extraHead,
    });
    writeFile(`posts/${post.slug}/index.html`, html);
  });

  // 归档
  writeFile(
    'archives/index.html',
    renderPage({
      title: '归档',
      description: `${site.title} 的全部文章归档`,
      canonical: '/archives/',
      content: renderArchivesPage(),
      active: 'archives',
    })
  );

  // 标签列表与标签页
  writeFile(
    'tags/index.html',
    renderPage({
      title: '标签',
      description: `${site.title} 的文章标签`,
      canonical: '/tags/',
      content: renderTagsPage(),
      active: 'tags',
    })
  );
  for (const tag of tags.slice().sort((a, b) => a.slug.localeCompare(b.slug, 'zh'))) {
    writeFile(
      `tags/${tag.slug}/index.html`,
      renderPage({
        title: `#${tag.name}`,
        description: `${site.title} 中标签为「${tag.name}」的文章`,
        canonical: tag.url,
        content: renderTagPage(tag),
        active: 'tags',
      })
    );
  }

  // 关于
  writeFile(
    'about/index.html',
    renderPage({
      title: '关于',
      description: `关于 ${site.author}`,
      canonical: '/about/',
      content: renderAboutPage(),
      active: 'about',
    })
  );

  // 搜索
  writeFile(
    'search/index.html',
    renderPage({
      title: '搜索',
      description: `搜索 ${site.title} 的文章`,
      canonical: '/search/',
      content: renderSearchPage(),
      active: 'search',
    })
  );

  // 404
  writeFile(
    '404.html',
    renderPage({
      title: '页面不存在',
      description: '404 - 页面不存在',
      canonical: '/404.html',
      content: render404Page(),
      bodyClass: 'page-404',
    })
  );

  // 订阅、站点地图、搜索索引、robots
  writeFile('feed.xml', buildFeed());
  writeFile('sitemap.xml', buildSitemap());
  writeFile('search.json', buildSearchIndex());
  writeFile('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);

  console.log(`构建完成：${posts.length} 篇文章 / ${tags.length} 个标签 / ${totalPages} 页首页`);
  for (const post of posts) console.log(`  · ${post.iso}  ${post.title}`);
}

build();

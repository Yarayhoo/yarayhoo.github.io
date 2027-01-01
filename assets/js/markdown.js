/**
 * 轻量 Markdown 渲染器（零依赖）
 * 支持：标题、段落、强调、行内代码、链接、图片、引用、列表、
 * 代码块（带简易语法高亮）、表格、分割线、自动目录提取
 */

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ------------------------------------------------------------------ */
/* Front matter                                                        */
/* ------------------------------------------------------------------ */

export function parseFrontMatter(raw) {
  const text = String(raw).replace(/^\uFEFF/, '');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/);
  if (!match) return { data: {}, content: text };

  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else if (value.startsWith('[') && value.endsWith(']')) {
      value = value
        .slice(1, -1)
        .split(',')
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    } else if (value === 'true' || value === 'false') {
      value = value === 'true';
    }
    data[key] = value;
  }
  return { data, content: text.slice(match[0].length) };
}

/* ------------------------------------------------------------------ */
/* 辅助函数                                                            */
/* ------------------------------------------------------------------ */

export function slugify(text = '') {
  return (
    String(text)
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section'
  );
}

function stripInline(text = '') {
  return String(text)
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/\*([^*]*)\*/g, '$1')
    .replace(/~~([^~]*)~~/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim();
}

/* ------------------------------------------------------------------ */
/* 行内渲染                                                            */
/* ------------------------------------------------------------------ */

/** 只允许安全协议；阻断 javascript: / data: 等注入向量 */
function safeUrl(url) {
  const value = String(url || '').trim();
  if (!value) return '#';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return /^(https?:|mailto:|tel:)/i.test(value) ? value : '#';
  }
  return value;
}

function renderInline(text) {
  const stash = [];
  const put = (html) => `\u0001${stash.push(html) - 1}\u0001`;
  let s = escapeHtml(text);

  // 行内代码
  s = s.replace(/`([^`]+)`/g, (_, code) => put(`<code>${code}</code>`));

  // 图片
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
    put(`<img src="${safeUrl(src)}" alt="${alt}" loading="lazy" decoding="async">`)
  );

  // 链接
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const external = /^https?:\/\//i.test(href);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return put(`<a href="${safeUrl(href)}"${attrs}>${label}</a>`);
  });

  // 强调
  s = s
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  // 单个换行视为换行（更适合中文写作）
  s = s.replace(/\n/g, '<br>');

  // 还原占位符
  s = s.replace(/\u0001(\d+)\u0001/g, (_, idx) => stash[Number(idx)]);
  return s;
}

/* ------------------------------------------------------------------ */
/* 代码高亮（轻量词法扫描）                                            */
/* ------------------------------------------------------------------ */

const KEYWORDS = {
  js: new Set(
    'const let var function return if else for while do switch case break continue new class extends super this import export from default async await try catch finally throw typeof instanceof in of null undefined true false yield delete void static get set'.split(
      ' '
    )
  ),
  py: new Set(
    'def class return if elif else for while in not and or import from as with try except finally raise lambda pass break continue None True False yield async await global nonlocal assert is del'.split(
      ' '
    )
  ),
  sh: new Set(
    'if then fi else elif for while do done case esac function in return exit echo cd export local set unset source sudo'.split(
      ' '
    )
  ),
  sql: new Set(
    'select from where insert into values update set delete create table alter drop join left right inner outer on group by order limit as and or not null'.split(
      ' '
    )
  ),
  json: new Set('true false null'.split(' ')),
  css: new Set(),
};

const LANGUAGE_FAMILY = {
  js: 'js',
  javascript: 'js',
  mjs: 'js',
  cjs: 'js',
  ts: 'js',
  typescript: 'js',
  jsx: 'js',
  tsx: 'js',
  json: 'json',
  py: 'py',
  python: 'py',
  sh: 'sh',
  bash: 'sh',
  shell: 'sh',
  zsh: 'sh',
  sql: 'sql',
  css: 'css',
  scss: 'css',
  less: 'css',
};

const LINE_COMMENT = { js: '//', py: '#', sh: '#', sql: '--', json: null, css: null };

function highlight(code, lang) {
  const family = LANGUAGE_FAMILY[String(lang || '').toLowerCase()];
  if (!family) return escapeHtml(code);

  const keywords = KEYWORDS[family];
  const lineComment = LINE_COMMENT[family];
  const hasBlockComment = family === 'js' || family === 'css' || family === 'sql';
  const n = code.length;
  let out = '';
  let i = 0;

  const push = (cls, text) => {
    const safe = escapeHtml(text);
    out += cls ? `<span class="tok-${cls}">${safe}</span>` : safe;
  };

  while (i < n) {
    const ch = code[i];

    // 块注释
    if (hasBlockComment && code.startsWith('/*', i)) {
      let end = code.indexOf('*/', i + 2);
      end = end === -1 ? n : end + 2;
      push('com', code.slice(i, end));
      i = end;
      continue;
    }

    // 行注释
    if (lineComment && code.startsWith(lineComment, i)) {
      // 避免把 URL 中的 // 当成注释：仅当位于行首或前面是空白/括号时才判定
      const prev = i === 0 ? '' : code[i - 1];
      const legit = lineComment === '//' ? prev === '' || /[\s(,{;]/.test(prev) : true;
      if (legit) {
        let end = code.indexOf('\n', i);
        if (end === -1) end = n;
        push('com', code.slice(i, end));
        i = end;
        continue;
      }
    }

    // 字符串
    if (ch === '"' || ch === "'" || (ch === '`' && family === 'js')) {
      let j = i + 1;
      while (j < n && code[j] !== ch) {
        if (code[j] === '\\') j++;
        j++;
      }
      if (j < n) j++;
      push('str', code.slice(i, j));
      i = j;
      continue;
    }

    // 数字
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxX._]/.test(code[j])) j++;
      push('num', code.slice(i, j));
      i = j;
      continue;
    }

    // 标识符 / 关键字
    if (/[A-Za-z_$\u00C0-\uFFFF]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$\u00C0-\uFFFF]/.test(code[j])) j++;
      const word = code.slice(i, j);
      if (keywords.has(word)) push('kw', word);
      else if (family === 'js' && /^[A-Z]/.test(word)) push('type', word);
      else push(null, word);
      i = j;
      continue;
    }

    push(null, ch);
    i++;
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* 块级渲染                                                            */
/* ------------------------------------------------------------------ */

const RE_BLANK = /^\s*$/;
const RE_FENCE = /^```(\S*)\s*$/;
const RE_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const RE_QUOTE = /^\s{0,3}>\s?/;
const RE_UL = /^\s{0,3}[-*+]\s+/;
const RE_OL = /^\s{0,3}\d+\.\s+/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const RE_TABLE_ROW = /\|/;

function isTableStart(lines, i) {
  return (
    RE_TABLE_ROW.test(lines[i]) &&
    i + 1 < lines.length &&
    RE_TABLE_ROW.test(lines[i + 1]) &&
    RE_TABLE_SEP.test(lines[i + 1])
  );
}

function isBlockStart(lines, i) {
  const line = lines[i];
  return (
    RE_FENCE.test(line) ||
    RE_HEADING.test(line) ||
    RE_HR.test(line) ||
    RE_QUOTE.test(line) ||
    RE_UL.test(line) ||
    RE_OL.test(line) ||
    isTableStart(lines, i)
  );
}

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
}

function uniqueId(text, used) {
  const base = slugify(text);
  let id = base;
  let n = 1;
  while (used.has(id)) id = `${base}-${++n}`;
  used.add(id);
  return id;
}

function parseBlocks(lines, ctx) {
  let out = '';
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (RE_BLANK.test(line)) {
      i++;
      continue;
    }

    // 代码块
    const fence = line.match(RE_FENCE);
    if (fence) {
      const lang = fence[1] || '';
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++; // 跳过结束围栏
      const code = buf.join('\n');
      const label = lang
        ? `<span class="code-lang">${escapeHtml(lang)}</span>`
        : '<span class="code-lang">text</span>';
      out +=
        `<div class="code-block">` +
        `<div class="code-head">${label}<button type="button" class="copy-btn" data-copy>复制</button></div>` +
        `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${highlight(code, lang)}</code></pre>` +
        `</div>\n`;
      continue;
    }

    // 标题
    const heading = line.match(RE_HEADING);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const id = uniqueId(stripInline(text), ctx.used);
      if (level >= 2 && level <= 4) {
        ctx.headings.push({ level, text: stripInline(text), id });
      }
      out += `<h${level} id="${id}">${renderInline(text)}</h${level}>\n`;
      i++;
      continue;
    }

    // 分割线
    if (RE_HR.test(line)) {
      out += '<hr>\n';
      i++;
      continue;
    }

    // 引用
    if (RE_QUOTE.test(line)) {
      const buf = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) {
        buf.push(lines[i].replace(RE_QUOTE, ''));
        i++;
      }
      out += `<blockquote>${parseBlocks(buf, ctx)}</blockquote>\n`;
      continue;
    }

    // 表格
    if (isTableStart(lines, i)) {
      const header = splitTableRow(lines[i]);
      const aligns = splitTableRow(lines[i + 1]).map((cell) => {
        if (/^:-+:$/.test(cell)) return 'center';
        if (/^-+:$/.test(cell)) return 'right';
        if (/^:-+$/.test(cell)) return 'left';
        return '';
      });
      i += 2;
      const rows = [];
      while (i < lines.length && RE_TABLE_ROW.test(lines[i]) && !RE_BLANK.test(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const alignAttr = (idx) => (aligns[idx] ? ` style="text-align:${aligns[idx]}"` : '');
      let table = '<div class="table-wrap"><table><thead><tr>';
      header.forEach((cell, idx) => {
        table += `<th${alignAttr(idx)}>${renderInline(cell)}</th>`;
      });
      table += '</tr></thead><tbody>';
      for (const row of rows) {
        table += '<tr>';
        for (let c = 0; c < header.length; c++) {
          table += `<td${alignAttr(c)}>${renderInline(row[c] || '')}</td>`;
        }
        table += '</tr>';
      }
      table += '</tbody></table></div>\n';
      out += table;
      continue;
    }

    // 无序列表
    if (RE_UL.test(line)) {
      const items = [];
      while (i < lines.length && RE_UL.test(lines[i])) {
        let item = lines[i].replace(RE_UL, '');
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !RE_UL.test(lines[i])) {
          item += '\n' + lines[i].trim();
          i++;
        }
        items.push(`<li>${renderInline(item)}</li>`);
      }
      out += `<ul>${items.join('')}</ul>\n`;
      continue;
    }

    // 有序列表
    if (RE_OL.test(line)) {
      const items = [];
      while (i < lines.length && RE_OL.test(lines[i])) {
        let item = lines[i].replace(RE_OL, '');
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !RE_OL.test(lines[i])) {
          item += '\n' + lines[i].trim();
          i++;
        }
        items.push(`<li>${renderInline(item)}</li>`);
      }
      out += `<ol>${items.join('')}</ol>\n`;
      continue;
    }

    // 段落
    const buf = [];
    while (i < lines.length && !RE_BLANK.test(lines[i]) && !isBlockStart(lines, i)) {
      buf.push(lines[i]);
      i++;
    }
    out += `<p>${renderInline(buf.join('\n'))}</p>\n`;
  }

  return out;
}

export function renderMarkdown(markdown = '') {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const ctx = { headings: [], used: new Set() };
  const html = parseBlocks(lines, ctx);
  return { html, headings: ctx.headings };
}

/** 去掉 Markdown 标记，得到用于摘要 / 搜索的纯文本 */
export function toPlainText(markdown = '') {
  return String(markdown)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/[#>*_~|`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

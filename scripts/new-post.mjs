/**
 * 新建文章
 * 用法：npm run new -- "文章标题"
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from './lib/markdown.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');

const title = process.argv.slice(2).join(' ').trim();
if (!title) {
  console.error('用法：npm run new -- "文章标题"');
  process.exit(1);
}

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const baseSlug = slugify(title) || `post-${Date.now()}`;
let slug = baseSlug;
let target = path.join(POSTS_DIR, `${slug}.md`);
let index = 2;
while (fs.existsSync(target)) {
  slug = `${baseSlug}-${index++}`;
  target = path.join(POSTS_DIR, `${slug}.md`);
}

const template = `---
title: ${title}
date: ${date}
tags: []
summary: 
---

在这里开始写正文。
`;

fs.mkdirSync(POSTS_DIR, { recursive: true });
fs.writeFileSync(target, template, 'utf8');

console.log(`已创建文章：content/posts/${slug}.md`);
console.log('写完后运行 npm run build 重新生成站点。');

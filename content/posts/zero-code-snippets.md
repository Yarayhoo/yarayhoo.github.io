---
title: 零散代码片段：从缓存到命令行
date: 2026-11-30
tags: [技术, 代码]
summary: 几个平时经常会用到的小片段：带过期时间的缓存、防抖函数、一条压平目录的 find 命令，以及一段用来校验 JSON 的 Python。
---

平时写代码，总有一些片段反复出现。与其每次重新想一遍，不如攒在一起，顺手记下来。

## 带过期时间的缓存

用 `Map` 加时间戳，十行以内就能实现一个够用的内存缓存：

```js
function createCache(ttl = 60_000) {
  const store = new Map();

  return {
    get(key) {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      store.set(key, { value, expiresAt: Date.now() + ttl });
    },
  };
}

const cache = createCache(5 * 60_000);
cache.set('greeting', 'hello');
console.log(cache.get('greeting')); // hello
```

## 防抖

事件监听里最常见的小工具，注意保留 `this` 和参数：

```js
function debounce(fn, wait = 300) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

const onInput = debounce((value) => {
  console.log('search:', value);
}, 200);
```

## 一条命令压平目录

想把某个文件夹里的所有文件挪到同一层，可以这样写：

```bash
find ./photos -type f | while read -r file; do
  name=$(basename "$file" | tr ' ' '_')
  mv "$file" "./flat/$name"
done
```

## 校验 JSON 文件

批量检查目录下的 JSON 是否合法，Python 写起来很省事：

```python
import json
from pathlib import Path

for path in Path("data").rglob("*.json"):
    try:
        json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"invalid: {path} -> {exc}")
```

## 一点样式

顺手记一个代码块圆角的写法：

```css
pre {
  overflow-x: auto;
  border-radius: 12px;
  padding: 16px 18px;
  background: #f6f2ea;
}
```

以及一个最小配置：

```json
{
  "postsPerPage": 4,
  "locale": "zh-CN",
  "rss": true
}
```

片段本身不复杂，价值在于下次需要的时候，能立刻想起来“我好像记过”。

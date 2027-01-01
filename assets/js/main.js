/* 站点交互：主题切换 / 移动端导航 / 阅读进度 / 代码复制 / 目录高亮 / 搜索 */
(function () {
  'use strict';

  var root = document.documentElement;
  var header = document.querySelector('.site-header');

  /* ---------- 深浅色主题 ---------- */
  var themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme', next);
      } catch (e) {
        /* 隐私模式下忽略 */
      }
    });
  }

  /* ---------- 页头滚动状态 ---------- */
  function updateHeader() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  /* ---------- 移动端导航 ---------- */
  var navToggle = document.getElementById('nav-toggle');
  var siteNav = document.getElementById('site-nav');

  function setNav(open) {
    if (!header || !navToggle) return;
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  }

  if (navToggle && header) {
    navToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setNav(!header.classList.contains('nav-open'));
    });

    document.addEventListener('click', function (event) {
      if (!header.classList.contains('nav-open')) return;
      if (!header.contains(event.target)) setNav(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setNav(false);
    });

    if (siteNav) {
      siteNav.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('a')) setNav(false);
      });
    }

    window.addEventListener('resize', function () {
      if (window.innerWidth > 720) setNav(false);
    });
  }

  /* ---------- 阅读进度条 ---------- */
  var progressBar = document.getElementById('reading-progress');
  if (progressBar) {
    var updateProgress = function () {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressBar.style.width = (ratio * 100).toFixed(2) + '%';
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
  }

  /* ---------- 代码块复制 ---------- */
  var copyButtons = document.querySelectorAll('[data-copy]');
  Array.prototype.forEach.call(copyButtons, function (button) {
    button.addEventListener('click', function () {
      var block = button.closest('.code-block');
      var code = block ? block.querySelector('code') : null;
      if (!code) return;

      var text = code.textContent || '';
      var original = button.textContent;

      var done = function (ok) {
        button.textContent = ok ? '已复制' : '复制失败';
        button.classList.toggle('is-copied', ok);
        window.setTimeout(function () {
          button.textContent = original;
          button.classList.remove('is-copied');
        }, 1600);
      };

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(
          function () {
            done(true);
          },
          function () {
            done(fallbackCopy(text));
          }
        );
      } else {
        done(fallbackCopy(text));
      }
    });
  });

  function fallbackCopy(text) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    textarea.remove();
    return ok;
  }

  /* ---------- 文章目录滚动高亮 ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.post-toc a'));
  if (tocLinks.length) {
    var pairs = [];
    tocLinks.forEach(function (link) {
      var href = link.getAttribute('href') || '';
      if (href.charAt(0) !== '#') return;
      var id = href.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (e) {
        /* 保持原样 */
      }
      var heading = document.getElementById(id);
      if (heading) pairs.push({ link: link, heading: heading });
    });

    if (pairs.length) {
      var spyTicking = false;
      var updateSpy = function () {
        spyTicking = false;
        var offset = 120;
        var current = null;
        for (var i = 0; i < pairs.length; i++) {
          if (pairs[i].heading.getBoundingClientRect().top <= offset) {
            current = pairs[i];
          } else {
            break;
          }
        }
        tocLinks.forEach(function (link) {
          link.classList.remove('is-active');
        });
        if (current) current.link.classList.add('is-active');
      };
      var onSpyScroll = function () {
        if (spyTicking) return;
        spyTicking = true;
        window.requestAnimationFrame(updateSpy);
      };
      window.addEventListener('scroll', onSpyScroll, { passive: true });
      window.addEventListener('resize', onSpyScroll);
      updateSpy();
    }
  }

  /* ---------- 搜索页 ---------- */
  var searchRoot = document.querySelector('[data-search-page]');
  if (searchRoot) {
    var input = document.getElementById('search-input');
    var form = document.getElementById('search-form');
    var statusEl = document.getElementById('search-status');
    var resultsEl = document.getElementById('search-results');
    var indexPromise = null;
    var latestToken = 0;

    var loadIndex = function () {
      if (!indexPromise) {
        indexPromise = fetch('/search.json').then(function (response) {
          if (!response.ok) throw new Error('search index unavailable');
          return response.json();
        });
      }
      return indexPromise;
    };

    var escapeHtml = function (value) {
      return String(value).replace(/[&<>"']/g, function (ch) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
      });
    };

    var highlight = function (text, query) {
      var safe = escapeHtml(text);
      if (!query) return safe;
      var needle = escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        return safe.replace(new RegExp(needle, 'gi'), function (match) {
          return '<mark>' + match + '</mark>';
        });
      } catch (e) {
        return safe;
      }
    };

    var renderResults = function (items, query) {
      resultsEl.innerHTML = items
        .map(function (item) {
          var content = item.content || '';
          var snippet = item.summary || '';
          var idx = content.toLowerCase().indexOf(query.toLowerCase());
          if (idx !== -1) {
            var start = Math.max(0, idx - 28);
            var end = Math.min(content.length, idx + query.length + 72);
            snippet =
              (start > 0 ? '…' : '') +
              content.slice(start, end) +
              (end < content.length ? '…' : '');
          }
          var tagHtml = (item.tags || [])
            .map(function (tag) {
              return '<span>#' + escapeHtml(tag) + '</span>';
            })
            .join('');
          return (
            '<article class="search-item">' +
            '<h2 class="search-item-title"><a href="' + item.url + '">' + highlight(item.title, query) + '</a></h2>' +
            '<div class="search-item-meta"><time datetime="' + item.date + '">' + item.date + '</time>' + tagHtml + '</div>' +
            '<p class="search-item-snippet">' + highlight(snippet, query) + '</p>' +
            '</article>'
          );
        })
        .join('');
    };

    var runSearch = function (rawQuery) {
      var query = String(rawQuery || '').trim();
      var token = ++latestToken;

      if (!query) {
        statusEl.textContent = '';
        resultsEl.innerHTML = '';
        return;
      }

      loadIndex().then(
        function (data) {
          if (token !== latestToken) return;
          var lower = query.toLowerCase();
          var terms = lower.split(/\s+/).filter(Boolean);
          var hits = [];

          data.forEach(function (item) {
            var haystack = (
              item.title +
              ' ' +
              item.summary +
              ' ' +
              (item.tags || []).join(' ') +
              ' ' +
              (item.content || '')
            ).toLowerCase();
            var matched = terms.every(function (term) {
              return haystack.indexOf(term) !== -1;
            });
            if (!matched) return;

            var score = 0;
            if (item.title.toLowerCase().indexOf(lower) !== -1) score += 10;
            if ((item.tags || []).some(function (tag) { return tag.toLowerCase().indexOf(lower) !== -1; })) score += 5;
            if (item.summary.toLowerCase().indexOf(lower) !== -1) score += 2;
            hits.push({ item: item, score: score });
          });

          hits.sort(function (a, b) {
            return b.score - a.score || (a.item.date < b.item.date ? 1 : -1);
          });

          if (!hits.length) {
            statusEl.textContent = '没有找到与「' + query + '」相关的文章，换个关键词试试。';
            resultsEl.innerHTML = '';
            return;
          }

          statusEl.textContent = '找到 ' + hits.length + ' 篇与「' + query + '」相关的文章';
          renderResults(
            hits.map(function (hit) { return hit.item; }),
            query
          );
        },
        function () {
          if (token !== latestToken) return;
          statusEl.textContent = '搜索索引加载失败，请刷新页面后重试。';
        }
      );
    };

    var syncQuery = function (query) {
      try {
        var url = new URL(window.location.href);
        if (query) url.searchParams.set('q', query);
        else url.searchParams.delete('q');
        window.history.replaceState(null, '', url.toString());
      } catch (e) {
        /* 忽略不支持的环境 */
      }
    };

    var debounceTimer = null;
    input.addEventListener('input', function () {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(function () {
        var query = input.value.trim();
        syncQuery(query);
        runSearch(query);
      }, 160);
    });

    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        runSearch(input.value);
      });
    }

    var initialQuery = new URLSearchParams(window.location.search).get('q') || '';
    if (initialQuery) {
      input.value = initialQuery;
      runSearch(initialQuery);
    }
  }
})();

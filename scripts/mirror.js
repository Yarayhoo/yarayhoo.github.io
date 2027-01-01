/* 静态镜像页面的轻量交互：主题、移动端导航、代码复制、首页搜索与标签筛选 */
(function () {
  'use strict';

  var root = document.documentElement;
  var header = document.getElementById('site-header');
  var themeToggle = document.getElementById('theme-toggle');
  var navToggle = document.getElementById('nav-toggle');

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme', next);
      } catch (e) {
        /* ignore */
      }
    });
  }

  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  function setNav(open) {
    if (!header || !navToggle) return;
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
  }

  if (navToggle) {
    navToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setNav(!header.classList.contains('nav-open'));
    });
  }

  document.addEventListener('click', function (event) {
    if (header && header.classList.contains('nav-open') && !header.contains(event.target)) {
      setNav(false);
    }
    var copyBtn = event.target.closest ? event.target.closest('[data-copy]') : null;
    if (copyBtn) copyCode(copyBtn);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') setNav(false);
  });

  function copyCode(button) {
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
    var fallback = function () {
      var area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      area.remove();
      done(ok);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        done(true);
      }, fallback);
    } else {
      fallback();
    }
  }

  /* 首页搜索与标签筛选 */
  var searchInput = document.getElementById('mirror-search');
  var cards = Array.prototype.slice.call(document.querySelectorAll('#mirror-list .post-card'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-tag-filter]'));
  var countEl = document.getElementById('mirror-count');
  var emptyEl = document.getElementById('mirror-empty');
  var params = new URLSearchParams(window.location.search);
  var state = {
    query: params.get('q') || '',
    tag: params.get('tag') || '',
  };

  if (searchInput && state.query) searchInput.value = state.query;

  function applyFilters() {
    var query = state.query.trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (card) {
      var tags = (card.getAttribute('data-tags') || '').split('|');
      var text = (card.textContent || '').toLowerCase();
      var matchesTag = !state.tag || tags.indexOf(state.tag) !== -1;
      var matchesQuery = !query || query.split(/\s+/).every(function (term) {
        return text.indexOf(term) !== -1;
      });
      var visible = matchesTag && matchesQuery;
      card.hidden = !visible;
      if (visible) shown += 1;
    });

    if (countEl) {
      countEl.textContent = state.query || state.tag ? '找到 ' + shown + ' 篇' : '共 ' + cards.length + ' 篇';
    }
    if (emptyEl) emptyEl.hidden = shown !== 0;

    chips.forEach(function (chip) {
      chip.classList.toggle('is-active', (chip.getAttribute('data-tag-filter') || '') === state.tag);
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      state.query = searchInput.value;
      applyFilters();
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      state.tag = chip.getAttribute('data-tag-filter') || '';
      applyFilters();
    });
  });

  if (cards.length) applyFilters();
})();

/** 通用工具：日期、阅读时长、提示、确认框等 */
import { escapeHtml } from './markdown.js';

export { escapeHtml };

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function formatRelative(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 0) return formatDate(iso);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
  return formatDate(iso);
}

export function readingTime(text = '') {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (text.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 400 + words / 220));
}

export function safeImageUrl(url) {
  const value = String(url || '').trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
  return '';
}

export function isDataImageUrl(url) {
  return /^data:image\//i.test(String(url || ''));
}

export function normalizeHex(value, fallback = '') {
  const raw = String(value || '').trim();
  const full = /^#?([0-9a-fA-F]{6})$/.exec(raw);
  if (full) return `#${full[1].toLowerCase()}`;
  const short = /^#?([0-9a-fA-F]{3})$/.exec(raw);
  if (short) {
    return `#${short[1]
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase()}`;
  }
  return fallback;
}

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

/** 规范化站长设置的页面背景，保证只包含受支持的字段与取值范围 */
export function normalizeBackground(input) {
  const bg = input && typeof input === 'object' ? input : {};
  const type = ['default', 'color', 'gradient', 'image'].includes(bg.type) ? bg.type : 'default';
  if (type === 'color') {
    return { type, color: normalizeHex(bg.color, '#f4e9d8') };
  }
  if (type === 'gradient') {
    return {
      type,
      from: normalizeHex(bg.from, '#eef4fa'),
      to: normalizeHex(bg.to, '#dfe9f3'),
      angle: clampInt(bg.angle, 0, 360, 135),
    };
  }
  if (type === 'image') {
    return {
      type,
      url: safeImageUrl(bg.url),
      overlay: ['auto', 'light', 'dark', 'none'].includes(bg.overlay) ? bg.overlay : 'auto',
      blur: clampInt(bg.blur, 0, 16, 0),
    };
  }
  return { type: 'default' };
}

export function initialOf(name = '') {
  const trimmed = String(name).trim();
  return trimmed ? Array.from(trimmed)[0].toUpperCase() : 'U';
}

export function avatarHtml(user, size = 'sm') {
  const name = user?.name || '用户';
  const url = safeImageUrl(user?.avatarUrl);
  if (url) {
    return `<img class="avatar avatar-${size}" src="${escapeHtml(url)}" alt="" referrerpolicy="no-referrer">`;
  }
  return `<span class="avatar avatar-${size} avatar-fallback" aria-hidden="true">${escapeHtml(initialOf(name))}</span>`;
}

export function parseTags(input) {
  const raw = String(input || '')
    .split(/[,，、\n]/)
    .map((item) => item.trim().replace(/^#+/, '').trim())
    .filter(Boolean);
  return [...new Set(raw)].slice(0, 8);
}

export function debounce(fn, wait = 200) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.textContent = message;
  root.appendChild(item);
  requestAnimationFrame(() => item.classList.add('is-visible'));
  setTimeout(() => {
    item.classList.remove('is-visible');
    setTimeout(() => item.remove(), 240);
  }, 2800);
}

export function setButtonBusy(button, busy, busyText = '处理中…') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.disabled = true;
    button.textContent = busyText;
    button.classList.add('is-busy');
  } else {
    button.disabled = false;
    if (button.dataset.originalText) button.textContent = button.dataset.originalText;
    button.classList.remove('is-busy');
  }
}

export function confirmDialog({
  title = '确认操作',
  message = '',
  confirmText = '确定',
  cancelText = '取消',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    if (!root) {
      resolve(window.confirm(message || title));
      return;
    }

    const previous = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text">
        <h2 class="modal-title" id="confirm-title">${escapeHtml(title)}</h2>
        <p class="modal-text" id="confirm-text">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn" data-act="cancel">${escapeHtml(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="confirm">${escapeHtml(confirmText)}</button>
        </div>
      </div>`;

    const onKey = (event) => {
      if (event.key === 'Escape') close(false);
    };

    const close = (value) => {
      document.removeEventListener('keydown', onKey);
      overlay.classList.remove('is-open');
      overlay.remove();
      if (previous && typeof previous.focus === 'function') previous.focus();
      resolve(value);
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(false);
        return;
      }
      const action = event.target.closest?.('[data-act]')?.dataset.act;
      if (action === 'cancel') close(false);
      if (action === 'confirm') close(true);
    });

    document.addEventListener('keydown', onKey);
    root.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
    const focusTarget = overlay.querySelector(danger ? '[data-act="cancel"]' : '[data-act="confirm"]');
    if (focusTarget) focusTarget.focus();
  });
}

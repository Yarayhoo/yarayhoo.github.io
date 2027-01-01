/** 应用入口：认证、路由与视图 */
import { SITE, PAGE_SIZE } from './config.js';
import { cloud, sdkReady } from './cloud.js';
import * as api from './api.js';
import { renderMarkdown, parseFrontMatter, toPlainText, escapeHtml } from './markdown.js';
import {
  formatDate,
  formatRelative,
  readingTime,
  avatarHtml,
  parseTags,
  toast,
  setButtonBusy,
  confirmDialog,
} from './utils.js';

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  comment:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-5.4A8 8 0 0 1 11 4h2a8 8 0 0 1 8 8Z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
};

const app = () => document.getElementById('app');

const state = {
  session: null,
  user: null,
  isAdmin: false,
  admin: null,
  rolesLoaded: false,
  roleError: null,
  posts: [],
  postsLoaded: false,
  comments: [],
  ui: { search: '', tag: '', limit: PAGE_SIZE },
  authNotice: null,
  pendingLoginToast: false,
};

let routeSeq = 0;
let currentRoute = { name: 'home' };
let currentPost = null;
let currentComments = [];
let currentCommentsError = null;

/** 多种登录方式的临时状态（发码结果与倒计时） */
const authUi = {
  tab: 'phone',
  pending: { phone: null, email: null },
  cooldownUntil: { phone: 0, email: 0 },
};

/* ------------------------------------------------------------------ */
/* 通用 UI 辅助                                                        */
/* ------------------------------------------------------------------ */

function showFormError(element, message) {
  if (!element) return;
  if (message) {
    element.textContent = message;
    element.hidden = false;
  } else {
    element.textContent = '';
    element.hidden = true;
  }
}

function showLoading() {
  const root = app();
  if (!root) return;
  root.innerHTML = `<div class="page-loading" role="status"><span class="spinner" aria-hidden="true"></span><span>正在加载…</span></div>`;
}

function rememberLoginReturn() {
  try {
    if (location.hash && !location.hash.startsWith('#/login')) {
      sessionStorage.setItem('yb_login_return', location.hash);
    }
  } catch (e) {
    /* 忽略隐私模式限制 */
  }
}

function go(path) {
  const target = '#' + (path.startsWith('/') ? path : `/${path}`);
  if (location.hash === target) {
    renderRoute();
  } else {
    location.hash = target;
  }
}

/* ------------------------------------------------------------------ */
/* 头部：登录状态与导航                                                */
/* ------------------------------------------------------------------ */

function updateHeader() {
  const authArea = document.getElementById('auth-area');
  if (authArea) {
    if (state.user) {
      const name = state.user.name || '用户';
      authArea.innerHTML = `
        <a class="user-chip" href="#/me" title="我的主页">
          ${avatarHtml(state.user, 'sm')}
          <span class="user-name">${escapeHtml(name)}</span>
        </a>
        <button class="btn btn-ghost btn-sm" id="logout-btn" type="button">退出</button>`;
      document.getElementById('logout-btn')?.addEventListener('click', handleLogout);
    } else {
      authArea.innerHTML = `<a class="btn btn-outline btn-sm" href="#/login">登录</a>`;
    }
  }

  document.querySelectorAll('[data-write-link]').forEach((el) => {
    el.hidden = !state.isAdmin;
  });
  document.querySelectorAll('[data-me-link]').forEach((el) => {
    el.hidden = !state.user;
  });
}

function setActiveNav(name) {
  const map = { home: 'home', post: 'home', about: 'about', me: 'me' };
  const active = map[name] || '';
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const isActive = link.dataset.nav === active;
    link.classList.toggle('is-active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function closeMobileNav() {
  const header = document.querySelector('.site-header');
  const toggle = document.getElementById('nav-toggle');
  if (!header) return;
  header.classList.remove('nav-open');
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '打开导航菜单');
  }
}

function setupStaticEvents() {
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const navToggle = document.getElementById('nav-toggle');

  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch (e) {
      /* 忽略 */
    }
  });

  const onScroll = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 8);
    updateReadingProgress();
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  navToggle?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!header) return;
    const open = !header.classList.contains('nav-open');
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  });

  document.addEventListener('click', (event) => {
    if (header?.classList.contains('nav-open') && !header.contains(event.target)) closeMobileNav();

    const loginLink = event.target.closest?.('a[href="#/login"]');
    if (loginLink) rememberLoginReturn();

    const claimBtn = event.target.closest?.('[data-claim-site]');
    if (claimBtn) {
      event.preventDefault();
      handleClaimSite(claimBtn);
      return;
    }

    const retryRoles = event.target.closest?.('[data-retry-roles]');
    if (retryRoles) {
      retryRoles.disabled = true;
      refreshRoles().then(() => renderRoute());
      return;
    }

    const copyBtn = event.target.closest?.('[data-copy]');
    if (copyBtn) copyCode(copyBtn);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMobileNav();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 820) closeMobileNav();
  });

  document.getElementById('skip-link')?.addEventListener('click', (event) => {
    event.preventDefault();
    const main = document.getElementById('app');
    if (main) {
      main.focus({ preventScroll: true });
      main.scrollIntoView({ block: 'start' });
    }
  });
}

/* ------------------------------------------------------------------ */
/* 认证                                                                */
/* ------------------------------------------------------------------ */

function cleanAuthParams(url) {
  for (const key of ['code', 'state', 'provider', 'error', 'error_description']) {
    url.searchParams.delete(key);
  }
}

async function loadSession() {
  if (!cloud) return;
  try {
    const { data, error } = await cloud.auth.getSession();
    if (error) {
      console.error('[blog] getSession failed', error);
      return;
    }
    state.session = data || null;
    state.user = data?.user || null;
  } catch (error) {
    console.error('[blog] getSession threw', error);
  }
}

async function refreshRoles() {
  if (!cloud) return;
  try {
    const roles = await api.fetchSiteRoles();
    state.rolesLoaded = true;
    state.roleError = null;
    state.admin = roles.find((row) => row.role === 'admin') || null;
    state.isAdmin = Boolean(state.user && state.admin && state.admin.owner_id === state.user.id);
  } catch (error) {
    console.error('[blog] role load failed', error);
    state.rolesLoaded = false;
    state.roleError = error?.message || '权限信息加载失败';
    state.isAdmin = false;
  }
  updateHeader();
}

async function bootAuth() {
  if (!cloud) return;
  const url = new URL(location.href);
  const hasCallbackParams = url.searchParams.has('code') || url.searchParams.has('error');
  const provider = url.searchParams.get('provider');
  let callback = { data: null, error: null };

  // 第三方登录回调分发：按 provider 调用对应处理器，避免把另一种方式的回调当成失败
  if (hasCallbackParams) {
    if (provider !== 'workbuddy' && provider !== 'wechat') {
      callback = {
        data: null,
        error: { message: '授权回调缺少有效的登录方式，请重新登录。' },
      };
    } else {
      try {
        callback =
          provider === 'workbuddy'
            ? await cloud.auth.handleWorkBuddyCallback()
            : await cloud.auth.handleWechatWebCallback();
      } catch (error) {
        console.error('[blog] auth callback error', error);
        callback = { data: null, error: { message: '登录回调处理失败，请重试。' } };
      }
    }
  }

  if (callback?.error) {
    state.authNotice = friendlyAuthError(callback.error, provider) || '登录失败，请重试。';
    cleanAuthParams(url);
    history.replaceState(null, '', `${url.pathname}${url.search}#/login`);
  } else if (callback?.data) {
    cleanAuthParams(url);
    const returnHash = takeLoginReturn();
    history.replaceState(null, '', `${url.pathname}${url.search}${returnHash}`);
    state.authNotice = null;
    state.pendingLoginToast = true;
  } else if (hasCallbackParams) {
    cleanAuthParams(url);
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash || '#/'}`);
  }

  await loadSession();
  if (callback?.data && !state.session) {
    state.session = callback.data;
    state.user = callback.data.user || null;
  }
}

/* ------------------------------ 多种登录方式 ------------------------------ */

const OTP_COOLDOWN_MS = 60_000;

function takeLoginReturn() {
  try {
    const saved = sessionStorage.getItem('yb_login_return');
    sessionStorage.removeItem('yb_login_return');
    if (saved && saved.startsWith('#/') && !saved.startsWith('#/login')) return saved;
  } catch (e) {
    /* 忽略 */
  }
  return '#/';
}

function friendlyAuthError(error, context) {
  const raw = String(error?.message || error || '').trim();
  if (!raw) return '';
  if (/未打开微信登录|未开启微信登录|wechat.*(disabled|not enabled|not open)/i.test(raw)) {
    return '微信登录尚未开启。请站长在云服务管理面板中启用「微信登录」后再试。';
  }
  if (/未开启|未打开|provider.*(disabled|not enabled)|login.*disabled/i.test(raw)) {
    if (context === 'wechat') return '微信登录尚未开启，请站长在云服务管理面板中启用后再试。';
    if (context === 'phone') return '手机号验证码登录尚未开启，请站长在云服务管理面板中启用后再试。';
    if (context === 'email') return '邮箱验证码登录尚未开启，请站长在云服务管理面板中启用后再试。';
  }
  return raw;
}

function showLoginError(message) {
  state.authNotice = message || null;
  const el = document.getElementById('login-error');
  if (!el) return;
  el.textContent = message || '';
  el.hidden = !message;
}

function clearLoginError() {
  showLoginError('');
}

function setFieldError(channel, message) {
  const el = document.getElementById(`otp-${channel}-field-error`);
  if (!el) return;
  el.textContent = message || '';
  el.hidden = !message;
}

function validateRecipient(channel, raw) {
  const value = String(raw || '').trim();
  if (channel === 'phone') {
    if (!/^1\d{10}$/.test(value)) return { error: '请输入正确的 11 位手机号' };
    return { value };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { error: '请输入正确的邮箱地址' };
  return { value };
}

async function startOAuth(provider, button) {
  if (!cloud) return;
  clearLoginError();
  if (location.hash && !location.hash.startsWith('#/login')) rememberLoginReturn();
  setButtonBusy(button, true, provider === 'wechat' ? '正在前往微信…' : '正在跳转到 WorkBuddy…');

  try {
    const { data, error } = await cloud.auth.signInWithOAuth({
      provider,
      redirectTo: new URL('/', location.origin).toString(),
    });
    if (error) throw error;
    if (!data || !data.url) throw new Error('未能获取授权地址，请稍后重试。');
    location.assign(data.url);
  } catch (error) {
    console.error(`[blog] ${provider} sign-in failed`, error);
    setButtonBusy(button, false);
    const message = friendlyAuthError(error, provider) || '登录发起失败，请稍后重试。';
    showLoginError(message);
  }
}

function applyOtpCooldown(channel) {
  const button = document.querySelector(`[data-send-otp="${channel}"]`);
  if (!button) return;
  if (button.dataset.timerId) {
    clearInterval(Number(button.dataset.timerId));
    delete button.dataset.timerId;
  }
  const remaining = Math.ceil(((authUi.cooldownUntil[channel] || 0) - Date.now()) / 1000);
  if (remaining <= 0) {
    button.disabled = false;
    button.textContent = '获取验证码';
    return;
  }
  button.disabled = true;
  button.textContent = `重新获取（${remaining}s）`;
  const timer = window.setInterval(() => {
    const left = Math.ceil((authUi.cooldownUntil[channel] - Date.now()) / 1000);
    if (left <= 0) {
      window.clearInterval(timer);
      button.disabled = false;
      button.textContent = '获取验证码';
      return;
    }
    button.textContent = `重新获取（${left}s）`;
  }, 1000);
  button.dataset.timerId = String(timer);
}

async function sendOtpCode(channel, button) {
  if (!cloud) return;
  const input = document.getElementById(`otp-${channel}`);
  const codeInput = document.getElementById(`otp-code-${channel}`);
  const statusEl = document.getElementById(`otp-${channel}-status`);
  setFieldError(channel, '');
  clearLoginError();
  if (statusEl) {
    statusEl.textContent = '';
    statusEl.hidden = true;
  }

  const { value, error: invalid } = validateRecipient(channel, input?.value);
  if (invalid) {
    setFieldError(channel, invalid);
    input?.focus();
    return;
  }
  if (Date.now() < (authUi.cooldownUntil[channel] || 0)) return;

  setButtonBusy(button, true, '发送中…');
  try {
    const payload = channel === 'phone' ? { phone: value } : { email: value };
    const { data, error } = await cloud.auth.sendOtp(payload);
    if (error) throw error;
    if (!data || !data.verificationId) throw new Error('验证码发送失败，请稍后重试。');

    authUi.pending[channel] = {
      channel,
      recipient: value,
      verificationId: data.verificationId,
      isExistingUser: Boolean(data.isExistingUser),
    };
    authUi.cooldownUntil[channel] = Date.now() + OTP_COOLDOWN_MS;
    setButtonBusy(button, false);
    applyOtpCooldown(channel);

    if (statusEl) {
      statusEl.textContent =
        channel === 'phone' ? '验证码已发送，请查看短信。' : '验证码已发送，请查收邮件。';
      statusEl.hidden = false;
    }
    codeInput?.focus();
  } catch (error) {
    console.error(`[blog] ${channel} otp send failed`, error);
    setButtonBusy(button, false);
    const message =
      friendlyAuthError(error, channel) ||
      String(error?.message || '').trim() ||
      '验证码发送失败，请稍后重试。';
    showLoginError(message);
  }
}

async function submitOtp(channel, submitButton) {
  if (!cloud) return;
  const input = document.getElementById(`otp-${channel}`);
  const codeInput = document.getElementById(`otp-code-${channel}`);
  setFieldError(channel, '');
  clearLoginError();

  const recipientRaw = input?.value || '';
  const code = (codeInput?.value || '').trim();
  const { value, error: invalid } = validateRecipient(channel, recipientRaw);
  if (invalid) {
    setFieldError(channel, invalid);
    input?.focus();
    return;
  }
  const pending = authUi.pending[channel];
  if (!pending || pending.recipient !== value) {
    showLoginError(`请先获取当前${channel === 'phone' ? '手机号' : '邮箱'}的验证码。`);
    input?.focus();
    return;
  }
  if (!/^\d{4,8}$/.test(code)) {
    setFieldError(channel, '请输入收到的数字验证码');
    codeInput?.focus();
    return;
  }

  setButtonBusy(submitButton, true, '登录中…');
  try {
    const payload =
      channel === 'phone'
        ? {
            phone: pending.recipient,
            verificationId: pending.verificationId,
            isExistingUser: pending.isExistingUser,
            token: code,
          }
        : {
            email: pending.recipient,
            verificationId: pending.verificationId,
            isExistingUser: pending.isExistingUser,
            token: code,
          };
    const { data, error } = await cloud.auth.verifyOtp(payload);
    if (error) throw error;
    if (!data || !data.user) throw new Error('登录失败，请稍后重试。');

    authUi.pending[channel] = null;
    authUi.cooldownUntil[channel] = 0;
    await completeLogin(data);
  } catch (error) {
    console.error('[blog] otp verify failed', error);
    setButtonBusy(submitButton, false);
    const raw = String(error?.message || '').trim();
    showLoginError(raw || '登录失败，请检查验证码后重试。');
  }
}

async function completeLogin(session) {
  state.session = session || null;
  state.user = session?.user || null;
  state.authNotice = null;
  await refreshRoles();
  updateHeader();
  const target = takeLoginReturn();
  go(target);
  toast('登录成功，欢迎回来。', 'success');
}

async function handleLogout() {
  const routeName = currentRoute.name;
  try {
    await cloud.auth.signOut();
  } catch (error) {
    console.error('[blog] sign-out error', error);
  }
  state.user = null;
  state.session = null;
  state.isAdmin = false;
  updateHeader();
  toast('已退出登录');
  if (['me', 'write', 'edit'].includes(routeName)) go('/');
  else await renderRoute();
}

async function handleClaimSite(button) {
  if (!state.user) {
    rememberLoginReturn();
    go('/login');
    return;
  }
  setButtonBusy(button, true, '认领中…');
  try {
    await api.claimAdminRole();
    toast('认领成功，你现在是本站站长。', 'success');
    await refreshRoles();
    await renderRoute();
  } catch (error) {
    setButtonBusy(button, false);
    if (error?.code === '23505') {
      toast('本站已经有站长了，无法重复认领。', 'error');
      await refreshRoles();
      await renderRoute();
    } else {
      toast(error?.message || '认领失败，请稍后重试。', 'error');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 阅读进度与代码复制                                                  */
/* ------------------------------------------------------------------ */

function updateReadingProgress() {
  const wrap = document.getElementById('reading-progress');
  const bar = document.getElementById('reading-progress-bar');
  if (!wrap || !bar || wrap.hidden) return;
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  bar.style.width = `${(ratio * 100).toFixed(2)}%`;
}

function copyCode(button) {
  const block = button.closest('.code-block');
  const code = block?.querySelector('code');
  if (!code) return;
  const text = code.textContent || '';
  const original = button.textContent;

  const done = (ok) => {
    button.textContent = ok ? '已复制' : '复制失败';
    button.classList.toggle('is-copied', ok);
    window.setTimeout(() => {
      button.textContent = original;
      button.classList.remove('is-copied');
    }, 1600);
  };

  const fallback = () => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    textarea.remove();
    return ok;
  };

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(fallback())
    );
  } else {
    done(fallback());
  }
}

/* ------------------------------------------------------------------ */
/* 路由                                                                */
/* ------------------------------------------------------------------ */

function parseRoute() {
  const raw = (location.hash || '#/').replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart);
  if (!segments.length) return { name: 'home', query };
  const [first, second] = segments;
  if (first === 'post') return { name: 'post', id: Number(second), query };
  if (first === 'write') return { name: 'write', query };
  if (first === 'edit') return { name: 'edit', id: Number(second), query };
  if (first === 'about') return { name: 'about', query };
  if (first === 'me') return { name: 'me', query };
  if (first === 'login') return { name: 'login', query };
  return { name: 'notfound', query };
}

async function renderRoute() {
  const seq = ++routeSeq;
  const route = parseRoute();
  currentRoute = route;
  currentPost = null;
  currentComments = [];
  currentCommentsError = null;

  setActiveNav(route.name);
  closeMobileNav();
  const progress = document.getElementById('reading-progress');
  if (progress) progress.hidden = true;
  window.scrollTo(0, 0);
  showLoading();

  try {
    if (route.name === 'home') await viewHome(seq, route);
    else if (route.name === 'post') await viewPost(seq, route);
    else if (route.name === 'write') await viewEditor(seq, null);
    else if (route.name === 'edit') await viewEditor(seq, route.id);
    else if (route.name === 'me') await viewMe(seq);
    else if (route.name === 'about') await viewAbout(seq);
    else if (route.name === 'login') viewLogin();
    else renderNotFound('页面走丢了');
  } catch (error) {
    if (seq !== routeSeq) return;
    console.error('[blog] route failed', error);
    renderRouteError(error?.message || '页面加载失败，请稍后重试。');
    return;
  }

  if (seq !== routeSeq) return;
  if (state.pendingLoginToast) {
    state.pendingLoginToast = false;
    toast('登录成功，欢迎回来。', 'success');
  }
}

/* ------------------------------------------------------------------ */
/* 首页                                                                */
/* ------------------------------------------------------------------ */

function heroHtml() {
  let primary;
  if (state.isAdmin) {
    primary = '<a class="btn btn-primary" href="#/write">写新文章</a>';
  } else if (state.user) {
    primary = '<a class="btn btn-primary" href="#/me">我的主页</a>';
  } else {
    primary = '<a class="btn btn-primary" href="#/login">登录参与</a>';
  }
  return `<section class="hero">
    <div class="container hero-inner">
      <p class="hero-eyebrow">${escapeHtml(SITE.tagline)}</p>
      <h1 class="hero-title">你好，我是 ${escapeHtml(SITE.author)}</h1>
      <p class="hero-desc">${escapeHtml(SITE.description)}</p>
      <div class="hero-actions">${primary}<a class="btn" href="#/about">关于本站</a></div>
    </div>
  </section>`;
}

function claimInnerHtml() {
  return `<div class="claim-text">
    <h2 class="claim-title">认领成为本站站长</h2>
    <p class="claim-desc">当前站点还没有站长。认领后你可以在线发布、编辑文章，并管理所有评论。</p>
  </div>
  <button class="btn btn-primary" type="button" data-claim-site>认领站长</button>`;
}

function homeBannersHtml() {
  if (!state.user) return '';
  if (state.roleError) {
    return `<div class="container"><div class="notice notice-warn">
      <span>站点权限信息加载失败，发文权限暂时不可用。</span>
      <button class="btn btn-sm" type="button" data-retry-roles>重试</button>
    </div></div>`;
  }
  if (state.rolesLoaded && !state.admin) {
    return `<div class="container"><div class="claim-card">${claimInnerHtml()}</div></div>`;
  }
  return '';
}

function homeHtml() {
  return `${heroHtml()}
  ${homeBannersHtml()}
  <section class="container section home-section">
    <div class="section-head">
      <h2 class="section-title">最新文章</h2>
      <span class="section-count" id="post-count"></span>
    </div>
    <div class="home-toolbar">
      <div class="search-box">
        ${ICONS.search}
        <label class="sr-only" for="home-search">搜索文章</label>
        <input id="home-search" class="search-input" type="search" placeholder="搜索标题、标签或正文…" value="${escapeHtml(state.ui.search)}" autocomplete="off" spellcheck="false">
      </div>
      <div class="tag-filter" id="home-tags" role="group" aria-label="按标签筛选"></div>
    </div>
    <div id="home-list" aria-live="polite"></div>
  </section>`;
}

function collectTags(posts) {
  const counts = new Map();
  posts.forEach((post) => {
    (post.tags || []).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'))
    .map(([name, count]) => ({ name, count }));
}

function filteredPosts() {
  const query = state.ui.search.trim().toLowerCase();
  const terms = query.split(/\s+/).filter(Boolean);
  return state.posts.filter((post) => {
    if (state.ui.tag && !(post.tags || []).includes(state.ui.tag)) return false;
    if (!terms.length) return true;
    const haystack = [
      post.title,
      post.excerpt,
      post.content,
      (post.tags || []).join(' '),
      post.author_name,
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

function postCardHtml(post, counts) {
  const tags = (post.tags || [])
    .map(
      (tag) =>
        `<li><a class="tag" href="#/?tag=${encodeURIComponent(tag)}">#${escapeHtml(tag)}</a></li>`
    )
    .join('');
  const commentCount = counts.get(Number(post.id)) || 0;
  const excerpt =
    post.excerpt || `${toPlainText(post.content || '').slice(0, 110)}${(post.content || '').length > 110 ? '…' : ''}`;
  return `<article class="post-card">
    <div class="post-card-meta">
      ${avatarHtml({ name: post.author_name }, 'xs')}
      <span>${escapeHtml(post.author_name || '匿名作者')}</span>
      <span class="dot" aria-hidden="true">·</span>
      <time datetime="${escapeHtml(post.created_at)}">${formatDate(post.created_at)}</time>
      <span class="dot" aria-hidden="true">·</span>
      <span>${readingTime(post.content || '')} 分钟阅读</span>
    </div>
    <h2 class="post-card-title"><a href="#/post/${post.id}">${escapeHtml(post.title)}</a></h2>
    <p class="post-card-summary">${escapeHtml(excerpt)}</p>
    <div class="post-card-footer">
      ${tags ? `<ul class="tag-list">${tags}</ul>` : '<span></span>'}
      <a class="comment-link" href="#/post/${post.id}?comments=1" aria-label="查看评论">${ICONS.comment}<span>${commentCount} 条评论</span></a>
    </div>
  </article>`;
}

function renderHomeList() {
  const tagsBox = document.getElementById('home-tags');
  const listBox = document.getElementById('home-list');
  const countEl = document.getElementById('post-count');
  if (!tagsBox || !listBox) return;

  const tags = collectTags(state.posts);
  const filtered = filteredPosts();
  const shown = filtered.slice(0, state.ui.limit);
  const counts = new Map();
  state.comments.forEach((comment) => {
    const id = Number(comment.post_id);
    counts.set(id, (counts.get(id) || 0) + 1);
  });

  tagsBox.innerHTML = [
    `<button type="button" class="chip${state.ui.tag ? '' : ' is-active'}" data-tag="">全部</button>`,
    ...tags.map(
      (tag) =>
        `<button type="button" class="chip${state.ui.tag === tag.name ? ' is-active' : ''}" data-tag="${escapeHtml(tag.name)}">#${escapeHtml(tag.name)}<span>${tag.count}</span></button>`
    ),
  ].join('');

  if (countEl) {
    countEl.textContent =
      state.ui.search || state.ui.tag ? `找到 ${filtered.length} 篇` : `共 ${filtered.length} 篇`;
  }

  if (!shown.length) {
    if (state.ui.search || state.ui.tag) {
      listBox.innerHTML = `<div class="empty-state"><p>没有找到匹配的文章。</p><button class="btn btn-sm" type="button" id="clear-filters">清除筛选</button></div>`;
    } else {
      listBox.innerHTML = `<div class="empty-state"><p>还没有文章。</p>${
        state.isAdmin
          ? '<a class="btn btn-primary btn-sm" href="#/write">写第一篇文章</a>'
          : ''
      }</div>`;
    }
    return;
  }

  listBox.innerHTML = `<div class="post-list">${shown
    .map((post) => postCardHtml(post, counts))
    .join('')}</div>
    ${
      filtered.length > shown.length
        ? `<div class="list-footer"><button class="btn" type="button" id="load-more">加载更多（还有 ${filtered.length - shown.length} 篇）</button></div>`
        : ''
    }`;
}

function bindHomeEvents() {
  const search = document.getElementById('home-search');
  const tags = document.getElementById('home-tags');
  const list = document.getElementById('home-list');

  search?.addEventListener('input', () => {
    state.ui.search = search.value;
    state.ui.limit = PAGE_SIZE;
    renderHomeList();
  });

  tags?.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-tag]');
    if (!button) return;
    state.ui.tag = button.dataset.tag || '';
    state.ui.limit = PAGE_SIZE;
    renderHomeList();
  });

  list?.addEventListener('click', (event) => {
    if (event.target.closest?.('#load-more')) {
      state.ui.limit += PAGE_SIZE;
      renderHomeList();
      return;
    }
    if (event.target.closest?.('#clear-filters')) {
      state.ui.search = '';
      state.ui.tag = '';
      state.ui.limit = PAGE_SIZE;
      if (search) search.value = '';
      renderHomeList();
    }
  });

  renderHomeList();
}

async function viewHome(seq, route) {
  state.ui.search = route.query.get('q') || '';
  state.ui.tag = route.query.get('tag') || '';
  state.ui.limit = PAGE_SIZE;

  const [postsResult, comments] = await Promise.all([
    api
      .fetchPublishedPosts()
      .then((data) => ({ ok: true, data }))
      .catch((error) => ({ ok: false, error })),
    api.fetchCommentsSummary().catch(() => []),
  ]);

  if (seq !== routeSeq) return;

  if (!postsResult.ok) {
    renderRouteError(postsResult.error?.message || '文章加载失败，请稍后重试。');
    return;
  }

  state.posts = postsResult.data;
  state.comments = comments;
  state.postsLoaded = true;

  document.title = `${SITE.title} · ${SITE.tagline}`;
  app().innerHTML = homeHtml();
  bindHomeEvents();
}

/* ------------------------------------------------------------------ */
/* 文章详情与评论                                                      */
/* ------------------------------------------------------------------ */

function commentItemHtml(comment) {
  const isOwner = Boolean(state.user && comment.owner_id === state.user.id);
  const isAdminAuthor = Boolean(state.admin && comment.owner_id === state.admin.owner_id);
  const canDelete = isOwner || state.isAdmin;
  return `<li class="comment-item">
    ${avatarHtml({ name: comment.author_name || '访客' }, 'md')}
    <div class="comment-main">
      <div class="comment-meta">
        <span class="comment-author">${escapeHtml(comment.author_name || '访客')}</span>
        ${isAdminAuthor ? '<span class="badge badge-admin">站长</span>' : ''}
        ${isOwner ? '<span class="badge badge-soft">我</span>' : ''}
        <time datetime="${escapeHtml(comment.created_at)}" title="${formatDate(comment.created_at)}">${formatRelative(comment.created_at)}</time>
      </div>
      <p class="comment-text">${escapeHtml(comment.content)}</p>
      ${canDelete ? `<button class="comment-delete" type="button" data-delete-comment="${comment.id}">删除</button>` : ''}
    </div>
  </li>`;
}

function commentFormHtml() {
  if (!state.user) {
    return `<div class="comment-login-prompt">
      <p>登录后即可发表评论，与作者交流。</p>
      <a class="btn btn-primary btn-sm" href="#/login">使用 WorkBuddy 登录</a>
    </div>`;
  }
  return `<form class="comment-form" id="comment-form" novalidate>
    <div class="comment-form-head">
      ${avatarHtml(state.user, 'sm')}
      <span>以 <strong>${escapeHtml(state.user.name || '用户')}</strong> 的身份评论</span>
    </div>
    <label class="sr-only" for="comment-content">评论内容</label>
    <textarea id="comment-content" class="textarea" name="content" rows="4" maxlength="1000" placeholder="写下你的想法…" required></textarea>
    <p class="form-error" id="comment-error" role="alert" hidden></p>
    <div class="comment-form-foot">
      <span class="char-count" id="comment-char-count">0 / 1000</span>
      <button class="btn btn-primary" type="submit" id="comment-submit">发表评论</button>
    </div>
  </form>`;
}

function renderCommentsRegion() {
  const region = document.getElementById('comments-region');
  if (!region || !currentPost) return;

  let body = '';
  if (currentCommentsError) {
    body = `<div class="notice notice-warn">
      <span>评论加载失败：${escapeHtml(currentCommentsError)}</span>
      <button class="btn btn-sm" type="button" data-retry-comments>重试</button>
    </div>`;
  } else if (!currentComments.length) {
    body = `<p class="comments-empty">还没有评论，${
      state.user ? '来说两句吧。' : '登录后来说两句吧。'
    }</p>`;
  } else {
    body = `<ul class="comment-list">${currentComments.map(commentItemHtml).join('')}</ul>`;
  }

  region.innerHTML = `<div class="comments-head">
      <h2 class="comments-title">评论<span class="comments-count">${currentComments.length}</span></h2>
    </div>
    ${commentFormHtml()}
    ${body}`;

  bindCommentEvents();
}

function bindCommentEvents() {
  const region = document.getElementById('comments-region');
  if (!region) return;

  const form = document.getElementById('comment-form');
  if (form) {
    const textarea = document.getElementById('comment-content');
    const counter = document.getElementById('comment-char-count');
    const submit = document.getElementById('comment-submit');
    const errorEl = document.getElementById('comment-error');

    textarea?.addEventListener('input', () => {
      if (counter) counter.textContent = `${textarea.value.length} / 1000`;
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!state.user) {
        go('/login');
        return;
      }
      const content = textarea.value.trim();
      if (!content) {
        showFormError(errorEl, '评论内容不能为空。');
        textarea.focus();
        return;
      }
      if (content.length > 1000) {
        showFormError(errorEl, '评论不能超过 1000 个字。');
        textarea.focus();
        return;
      }
      showFormError(errorEl, '');
      setButtonBusy(submit, true, '发布中…');
      try {
        const created = await api.createComment({
          post_id: currentPost.id,
          content,
          author_name: state.user.name || '用户',
        });
        currentComments.push(created);
        currentCommentsError = null;
        renderCommentsRegion();
        toast('评论已发布', 'success');
      } catch (error) {
        setButtonBusy(submit, false);
        showFormError(errorEl, error?.message || '评论发布失败，请稍后重试。');
      }
    });
  }

  region.onclick = async (event) => {
    const deleteBtn = event.target.closest?.('[data-delete-comment]');
    if (deleteBtn) {
      const id = Number(deleteBtn.dataset.deleteComment);
      const ok = await confirmDialog({
        title: '删除这条评论？',
        message: '删除后无法恢复。',
        confirmText: '删除',
        danger: true,
      });
      if (!ok) return;
      deleteBtn.disabled = true;
      try {
        await api.deleteComment(id);
        currentComments = currentComments.filter((item) => Number(item.id) !== id);
        renderCommentsRegion();
        toast('评论已删除', 'success');
      } catch (error) {
        deleteBtn.disabled = false;
        toast(error?.message || '删除失败，请稍后重试。', 'error');
      }
      return;
    }

    if (event.target.closest?.('[data-retry-comments]')) {
      try {
        currentComments = await api.fetchCommentsForPost(currentPost.id);
        currentCommentsError = null;
      } catch (error) {
        currentCommentsError = error?.message || '评论加载失败，请稍后重试。';
      }
      renderCommentsRegion();
    }
  };
}

function postPageHtml(post) {
  const tags = (post.tags || [])
    .map(
      (tag) =>
        `<li><a class="tag" href="#/?tag=${encodeURIComponent(tag)}">#${escapeHtml(tag)}</a></li>`
    )
    .join('');
  const adminActions = state.isAdmin
    ? `<div class="post-admin-actions">
        <a class="btn btn-sm" href="#/edit/${post.id}">${ICONS.edit}<span>编辑</span></a>
        <button class="btn btn-sm btn-danger-ghost" type="button" id="delete-post-btn">${ICONS.trash}<span>删除</span></button>
      </div>`
    : '';
  return `<article class="post container">
    <header class="post-header">
      <a class="back-link" href="#/">← 返回文章列表</a>
      <div class="post-meta">
        ${avatarHtml({ name: post.author_name }, 'xs')}
        <span>${escapeHtml(post.author_name || '匿名作者')}</span>
        <span class="dot" aria-hidden="true">·</span>
        <time datetime="${escapeHtml(post.created_at)}">${formatDate(post.created_at)}</time>
        <span class="dot" aria-hidden="true">·</span>
        <span>${readingTime(post.content || '')} 分钟阅读</span>
        ${post.published === false ? '<span class="badge badge-draft">草稿</span>' : ''}
      </div>
      <h1 class="post-title">${escapeHtml(post.title)}</h1>
      ${post.excerpt ? `<p class="post-subtitle">${escapeHtml(post.excerpt)}</p>` : ''}
      <div class="post-header-foot">
        ${tags ? `<ul class="tag-list">${tags}</ul>` : '<span></span>'}
        ${adminActions}
      </div>
    </header>
    <div class="post-body">
      <div class="post-content">${renderMarkdown(post.content || '').html}</div>
    </div>
    <section class="comments" id="comments" aria-label="评论区">
      <div id="comments-region"></div>
    </section>
  </article>`;
}

function bindPostEvents(post) {
  const deleteBtn = document.getElementById('delete-post-btn');
  deleteBtn?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '删除这篇文章？',
      message: `《${post.title}》以及它的全部评论将被永久删除，无法恢复。`,
      confirmText: '删除文章',
      danger: true,
    });
    if (!ok) return;
    setButtonBusy(deleteBtn, true, '删除中…');
    try {
      await api.deletePost(post.id);
      state.postsLoaded = false;
      toast('文章已删除', 'success');
      go('/');
    } catch (error) {
      setButtonBusy(deleteBtn, false);
      toast(error?.message || '删除失败，请稍后重试。', 'error');
    }
  });
}

async function viewPost(seq, route) {
  if (!Number.isFinite(route.id)) {
    renderNotFound('文章不存在或已被删除');
    return;
  }

  let post;
  try {
    post = await api.fetchPost(route.id);
  } catch (error) {
    if (seq !== routeSeq) return;
    renderRouteError(error?.message || '文章加载失败，请稍后重试。');
    return;
  }
  if (seq !== routeSeq) return;
  if (!post) {
    renderNotFound('文章不存在或已被删除');
    return;
  }

  currentPost = post;
  currentComments = [];
  currentCommentsError = null;

  let comments = [];
  let commentsError = null;
  try {
    comments = await api.fetchCommentsForPost(post.id);
  } catch (error) {
    commentsError = error?.message || '评论加载失败，请稍后重试。';
  }
  if (seq !== routeSeq) return;
  currentComments = comments;
  currentCommentsError = commentsError;

  document.title = `${post.title} · ${SITE.title}`;
  app().innerHTML = postPageHtml(post);
  const progress = document.getElementById('reading-progress');
  if (progress) progress.hidden = false;
  updateReadingProgress();

  renderCommentsRegion();
  bindPostEvents(post);

  if (route.query.get('comments') === '1') {
    requestAnimationFrame(() => {
      document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}

/* ------------------------------------------------------------------ */
/* 写作 / 编辑                                                         */
/* ------------------------------------------------------------------ */

function renderAdminNotice() {
  const message = state.admin
    ? '本站已有站长，当前账号只能发表评论。'
    : '当前站点还没有站长。登录后认领站长身份，即可发布和管理文章。';
  app().innerHTML = `<section class="container narrow section">
    <div class="state-card">
      <div class="state-icon">${ICONS.lock}</div>
      <h1 class="state-title">只有站长可以发布文章</h1>
      <p class="state-desc">${escapeHtml(message)}</p>
      <div class="state-actions">
        ${!state.admin ? '<button class="btn btn-primary" type="button" data-claim-site>认领站长</button>' : ''}
        <a class="btn" href="#/">返回首页</a>
      </div>
    </div>
  </section>`;
}

function editorHtml(post) {
  const isEdit = Boolean(post);
  const tags = Array.isArray(post?.tags) ? post.tags.join(', ') : '';
  const publishChecked = isEdit ? post.published !== false : true;
  return `<section class="container section editor">
    <header class="page-head editor-head">
      <a class="back-link" href="${isEdit ? `#/post/${post.id}` : '#/'}">← 返回</a>
      <p class="eyebrow">${isEdit ? 'EDIT POST' : 'NEW POST'}</p>
      <h1 class="page-title">${isEdit ? '编辑文章' : '写新文章'}</h1>
    </header>
    <form id="editor-form" class="editor-form" novalidate>
      <div class="field">
        <label for="post-title">标题 <span class="req">*</span></label>
        <input id="post-title" name="title" class="input input-lg" type="text" maxlength="80" placeholder="给文章起个好标题" value="${escapeHtml(post?.title || '')}" required>
      </div>
      <div class="field">
        <label for="post-excerpt">摘要</label>
        <textarea id="post-excerpt" name="excerpt" class="textarea" rows="2" maxlength="200" placeholder="一句话概括这篇文章（可选，留空会自动截取正文开头）">${escapeHtml(post?.excerpt || '')}</textarea>
      </div>
      <div class="field">
        <label for="post-tags">标签</label>
        <input id="post-tags" name="tags" class="input" type="text" maxlength="120" placeholder="用逗号分隔，例如：随笔, 技术（最多 8 个）" value="${escapeHtml(tags)}">
      </div>
      <div class="field">
        <div class="editor-tabs" role="tablist" aria-label="编辑与预览">
          <button type="button" class="editor-tab is-active" data-tab="edit" role="tab" aria-selected="true">编辑</button>
          <button type="button" class="editor-tab" data-tab="preview" role="tab" aria-selected="false">预览</button>
          <span class="editor-hint">支持 Markdown：标题、列表、引用、代码块、表格、图片</span>
        </div>
        <label class="sr-only" for="post-content">正文</label>
        <textarea id="post-content" name="content" class="textarea editor-textarea" rows="18" placeholder="在这里开始写作…" required>${escapeHtml(post?.content || '')}</textarea>
        <div id="editor-preview" class="editor-preview" hidden></div>
      </div>
      <div class="editor-footer">
        <label class="switch">
          <input type="checkbox" id="publish-toggle" ${publishChecked ? 'checked' : ''}>
          <span class="switch-track" aria-hidden="true"></span>
          <span class="switch-label">立即发布（取消勾选则保存为草稿）</span>
        </label>
        <div class="editor-actions">
          <a class="btn" href="${isEdit ? `#/post/${post.id}` : '#/'}">取消</a>
          <button class="btn btn-primary" type="submit" id="save-post-btn">${publishChecked ? '发布文章' : '保存草稿'}</button>
        </div>
      </div>
      <p class="form-error" id="editor-error" role="alert" hidden></p>
    </form>
  </section>`;
}

function bindEditorEvents(post) {
  const form = document.getElementById('editor-form');
  if (!form) return;
  const titleInput = document.getElementById('post-title');
  const excerptInput = document.getElementById('post-excerpt');
  const tagsInput = document.getElementById('post-tags');
  const contentInput = document.getElementById('post-content');
  const preview = document.getElementById('editor-preview');
  const tabs = Array.from(form.querySelectorAll('.editor-tab'));
  const publishToggle = document.getElementById('publish-toggle');
  const saveBtn = document.getElementById('save-post-btn');
  const errorEl = document.getElementById('editor-error');

  const updateSaveLabel = () => {
    if (!saveBtn) return;
    if (publishToggle.checked) saveBtn.textContent = post ? '保存并发布' : '发布文章';
    else saveBtn.textContent = '保存草稿';
  };
  updateSaveLabel();
  publishToggle?.addEventListener('change', updateSaveLabel);

  const activateTab = (name) => {
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    if (name === 'preview') {
      const value = contentInput.value.trim();
      preview.innerHTML = value
        ? `<div class="post-content editor-preview-content">${renderMarkdown(value).html}</div>`
        : '<p class="muted-text">还没有内容可以预览。</p>';
      contentInput.hidden = true;
      preview.hidden = false;
    } else {
      contentInput.hidden = false;
      preview.hidden = true;
      contentInput.focus();
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => activateTab(tab.dataset.tab));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormError(errorEl, '');

    const title = titleInput.value.trim();
    const excerptRaw = excerptInput.value.trim();
    const content = contentInput.value.trim();
    const tags = parseTags(tagsInput.value);
    const published = Boolean(publishToggle.checked);

    if (!title) {
      showFormError(errorEl, '请填写文章标题。');
      titleInput.focus();
      return;
    }
    if (title.length > 80) {
      showFormError(errorEl, '标题不能超过 80 个字。');
      titleInput.focus();
      return;
    }
    if (!content) {
      showFormError(errorEl, '正文不能为空。');
      activateTab('edit');
      contentInput.focus();
      return;
    }
    if (excerptRaw.length > 200) {
      showFormError(errorEl, '摘要不能超过 200 个字。');
      excerptInput.focus();
      return;
    }

    let excerpt = excerptRaw;
    if (!excerpt) {
      const plain = toPlainText(content);
      excerpt = plain.length > 110 ? `${plain.slice(0, 110)}…` : plain;
    }

    const payload = { title, excerpt, content, tags, published };
    if (!post) payload.author_name = state.user.name || SITE.author;

    setButtonBusy(saveBtn, true, published ? '发布中…' : '保存中…');
    try {
      const saved = post ? await api.updatePost(post.id, payload) : await api.createPost(payload);
      state.postsLoaded = false;
      toast(post ? '文章已更新' : published ? '文章已发布' : '草稿已保存', 'success');
      go(`/post/${saved.id}`);
    } catch (error) {
      setButtonBusy(saveBtn, false);
      updateSaveLabel();
      showFormError(errorEl, error?.message || '保存失败，请稍后重试。');
      errorEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

async function viewEditor(seq, postId) {
  if (!state.user) {
    rememberLoginReturn();
    go('/login');
    return;
  }

  if (!state.rolesLoaded) {
    await refreshRoles();
    if (seq !== routeSeq) return;
  }
  if (!state.rolesLoaded) {
    renderRouteError(state.roleError || '权限信息加载失败，请稍后重试。');
    return;
  }
  if (!state.isAdmin) {
    document.title = `写文章 · ${SITE.title}`;
    renderAdminNotice();
    return;
  }

  let post = null;
  if (postId !== null) {
    if (!Number.isFinite(postId)) {
      renderNotFound('文章不存在或已被删除');
      return;
    }
    try {
      post = await api.fetchPost(postId);
    } catch (error) {
      if (seq !== routeSeq) return;
      renderRouteError(error?.message || '文章加载失败，请稍后重试。');
      return;
    }
    if (seq !== routeSeq) return;
    if (!post) {
      renderNotFound('文章不存在或已被删除');
      return;
    }
  }

  document.title = `${post ? '编辑文章' : '写新文章'} · ${SITE.title}`;
  app().innerHTML = editorHtml(post);
  bindEditorEvents(post);
  if (!post) document.getElementById('post-title')?.focus();
}

/* ------------------------------------------------------------------ */
/* 我的主页                                                            */
/* ------------------------------------------------------------------ */

function meHtml(comments, drafts, loadError) {
  const postTitle = (id) =>
    state.posts.find((post) => Number(post.id) === Number(id))?.title || `文章 #${id}`;
  const roleBadge = state.isAdmin
    ? '<span class="badge badge-admin">站长</span>'
    : '<span class="badge badge-soft">读者</span>';

  const draftSection = state.isAdmin
    ? `<section class="me-section">
        <div class="me-section-head"><h2>草稿箱</h2><span>${drafts.length} 篇</span></div>
        ${
          drafts.length
            ? `<ul class="draft-list">${drafts
                .map(
                  (draft) => `<li>
                    <div class="draft-info">
                      <a href="#/post/${draft.id}">${escapeHtml(draft.title)}</a>
                      <span class="draft-meta">${formatDate(draft.created_at)} · ${readingTime(draft.content || '')} 分钟阅读</span>
                    </div>
                    <a class="btn btn-sm" href="#/edit/${draft.id}">编辑</a>
                  </li>`
                )
                .join('')}</ul>`
            : '<p class="muted-text">草稿箱是空的。<a href="#/write">写一篇新文章</a></p>'
        }
      </section>`
    : '';

  return `<section class="container section me-page">
    <header class="page-head me-head">
      <p class="eyebrow">MY SPACE</p>
      <h1 class="page-title">我的主页</h1>
    </header>

    <div class="profile-card">
      <div class="profile-main">
        ${avatarHtml(state.user, 'xl')}
        <div>
          <h2 class="profile-name">${escapeHtml(state.user.name || '用户')} ${roleBadge}</h2>
          <p class="profile-sub">已通过 WorkBuddy 账号登录${state.isAdmin ? ' · 本站站长' : ' · 可以发表评论'}</p>
        </div>
      </div>
      <div class="profile-actions">
        ${state.isAdmin ? '<a class="btn btn-primary btn-sm" href="#/write">写新文章</a>' : ''}
        <button class="btn btn-sm" type="button" id="me-logout">退出登录</button>
      </div>
    </div>

    ${
      state.roleError
        ? `<div class="notice notice-warn"><span>站点权限信息加载失败：${escapeHtml(state.roleError)}</span><button class="btn btn-sm" type="button" data-retry-roles>重试</button></div>`
        : ''
    }
    ${
      state.rolesLoaded && !state.admin
        ? `<div class="claim-card me-claim">${claimInnerHtml()}</div>`
        : ''
    }
    ${
      loadError
        ? `<div class="notice notice-warn"><span>部分数据加载失败：${escapeHtml(loadError)}</span><button class="btn btn-sm" type="button" id="retry-me">重试</button></div>`
        : ''
    }

    ${draftSection}

    <section class="me-section">
      <div class="me-section-head"><h2>我的评论</h2><span>${comments.length} 条</span></div>
      ${
        comments.length
          ? `<ul class="my-comments">${comments
              .map(
                (comment) => `<li>
                  <div class="my-comment-meta">
                    <a href="#/post/${comment.post_id}">${escapeHtml(postTitle(comment.post_id))}</a>
                    <time datetime="${escapeHtml(comment.created_at)}">${formatRelative(comment.created_at)}</time>
                  </div>
                  <p class="my-comment-text">${escapeHtml(comment.content)}</p>
                </li>`
              )
              .join('')}</ul>`
          : '<p class="muted-text">还没有发表过评论。去 <a href="#/">首页</a> 看看文章吧。</p>'
      }
    </section>
  </section>`;
}

async function viewMe(seq) {
  if (!state.user) {
    rememberLoginReturn();
    go('/login');
    return;
  }

  if (!state.rolesLoaded && !state.roleError) {
    await refreshRoles();
    if (seq !== routeSeq) return;
  }

  let comments = [];
  let drafts = [];
  let loadError = null;
  try {
    const tasks = [api.fetchMyComments(state.user.id)];
    if (state.isAdmin) tasks.push(api.fetchDraftPosts());
    if (!state.postsLoaded) tasks.push(api.fetchPublishedPosts());
    const [mine, ...rest] = await Promise.all(tasks);
    comments = mine;
    let index = 0;
    if (state.isAdmin) drafts = rest[index++] || [];
    if (!state.postsLoaded && rest[index]) {
      state.posts = rest[index];
      state.postsLoaded = true;
    }
  } catch (error) {
    loadError = error?.message || '数据加载失败，请稍后重试。';
  }

  if (seq !== routeSeq) return;
  document.title = `我的主页 · ${SITE.title}`;
  app().innerHTML = meHtml(comments, drafts, loadError);
  document.getElementById('me-logout')?.addEventListener('click', handleLogout);
  document.getElementById('retry-me')?.addEventListener('click', () => renderRoute());
}

/* ------------------------------------------------------------------ */
/* 关于 / 登录 / 404 / 错误                                            */
/* ------------------------------------------------------------------ */

async function viewAbout(seq) {
  let html = '<p>这里是 Yarayhoo 的个人博客。</p>';
  try {
    const response = await fetch('content/about.md', { cache: 'no-cache' });
    if (!response.ok) throw new Error('about not found');
    const raw = await response.text();
    const { content } = parseFrontMatter(raw);
    html = renderMarkdown(content).html;
  } catch (error) {
    console.warn('[blog] about.md 加载失败，使用默认文案', error);
  }
  if (seq !== routeSeq) return;

  document.title = `关于 · ${SITE.title}`;
  app().innerHTML = `<header class="page-head container">
      <p class="eyebrow">ABOUT</p>
      <h1 class="page-title">关于我</h1>
      <p class="page-desc">关于这个博客，以及写它的人。</p>
    </header>
    <section class="container section">
      <div class="prose">${html}</div>
    </section>`;
}

function switchLoginTab(tab, focus = false) {
  if (!['phone', 'email', 'wechat'].includes(tab)) tab = 'phone';
  authUi.tab = tab;
  document.querySelectorAll('[data-login-tab]').forEach((button) => {
    const active = button.dataset.loginTab === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-login-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.loginPanel !== tab;
  });
  if (focus) {
    const target = document.querySelector(
      `[data-login-panel="${tab}"] input, [data-login-panel="${tab}"] button`
    );
    target?.focus();
  }
}

function otpFormHtml(channel) {
  const isPhone = channel === 'phone';
  const label = isPhone ? '手机号' : '邮箱';
  const inputType = isPhone ? 'tel' : 'email';
  const placeholder = isPhone ? '请输入 11 位手机号' : '请输入邮箱地址';
  const attrs = isPhone ? ' inputmode="numeric" maxlength="11"' : '';
  return `<form class="otp-form" id="otp-form-${channel}" novalidate>
    <label class="field-label" for="otp-${channel}">${label}</label>
    <input class="input" id="otp-${channel}" name="${channel}" type="${inputType}"${attrs} autocomplete="${isPhone ? 'tel' : 'email'}" placeholder="${placeholder}">
    <div class="otp-code-row">
      <label class="sr-only" for="otp-code-${channel}">验证码</label>
      <input class="input" id="otp-code-${channel}" name="code" type="text" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="验证码">
      <button class="btn otp-send-btn" type="button" data-send-otp="${channel}">获取验证码</button>
    </div>
    <p class="field-error" id="otp-${channel}-field-error" role="alert" hidden></p>
    <p class="otp-status" id="otp-${channel}-status" role="status" hidden></p>
    <button class="btn btn-primary btn-block" type="submit">登录 / 注册</button>
  </form>`;
}

function bindLoginEvents() {
  document.getElementById('wb-login-btn')?.addEventListener('click', (event) => {
    startOAuth('workbuddy', event.currentTarget);
  });
  document.getElementById('wechat-login-btn')?.addEventListener('click', (event) => {
    startOAuth('wechat', event.currentTarget);
  });
  document.querySelectorAll('[data-login-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      clearLoginError();
      switchLoginTab(button.dataset.loginTab, true);
    });
  });

  ['phone', 'email'].forEach((channel) => {
    const form = document.getElementById(`otp-form-${channel}`);
    const input = document.getElementById(`otp-${channel}`);
    const sendBtn = form?.querySelector(`[data-send-otp="${channel}"]`);
    sendBtn?.addEventListener('click', () => sendOtpCode(channel, sendBtn));
    input?.addEventListener('input', () => {
      setFieldError(channel, '');
      if (channel === 'phone') {
        const digits = input.value.replace(/\D/g, '').slice(0, 11);
        if (input.value !== digits) input.value = digits;
      }
    });
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      submitOtp(channel, form.querySelector('button[type="submit"]'));
    });
    applyOtpCooldown(channel);
  });
}

function viewLogin() {
  document.title = `登录 · ${SITE.title}`;

  if (state.user) {
    app().innerHTML = `<section class="container narrow section login-page">
      <div class="login-card">
        <div class="login-avatar">${avatarHtml(state.user, 'xl')}</div>
        <h1 class="login-title">你已登录</h1>
        <p class="login-desc">你好，<strong>${escapeHtml(state.user.name || '用户')}</strong>${state.isAdmin ? '（站长）' : ''}。现在可以发表评论${state.isAdmin ? '、发布和管理文章' : ''}。</p>
        <div class="login-actions">
          <a class="btn btn-primary" href="#/">进入博客</a>
          ${state.isAdmin ? '<a class="btn" href="#/write">写文章</a>' : ''}
          <button class="btn" type="button" id="login-logout">退出登录</button>
        </div>
      </div>
    </section>`;
    document.getElementById('login-logout')?.addEventListener('click', handleLogout);
    return;
  }

  const isLocal = ['localhost', '127.0.0.1', '::1', ''].includes(location.hostname);
  const activeTab = ['phone', 'email', 'wechat'].includes(authUi.tab) ? authUi.tab : 'phone';
  app().innerHTML = `<section class="container narrow section login-page">
    <div class="login-card">
      <div class="brand-mark login-mark" aria-hidden="true">Y</div>
      <h1 class="login-title">登录 ${escapeHtml(SITE.title)} 博客</h1>
      <p class="login-desc">登录后即可发表评论；站长登录后还能在线发布和管理文章。</p>

      <button class="btn btn-primary btn-block" id="wb-login-btn" type="button">使用 WorkBuddy 登录</button>
      <p class="login-tip">跳转到 WorkBuddy 授权页，授权后自动返回本站。</p>

      <div class="login-divider"><span>或使用其他方式</span></div>

      <div class="login-tabs" role="tablist" aria-label="其他登录方式">
        <button type="button" class="login-tab" role="tab" data-login-tab="phone" aria-selected="false">手机号</button>
        <button type="button" class="login-tab" role="tab" data-login-tab="email" aria-selected="false">邮箱</button>
        <button type="button" class="login-tab" role="tab" data-login-tab="wechat" aria-selected="false">微信</button>
      </div>

      <div class="login-panel" data-login-panel="phone" hidden>
        ${otpFormHtml('phone')}
      </div>
      <div class="login-panel" data-login-panel="email" hidden>
        ${otpFormHtml('email')}
      </div>
      <div class="login-panel" data-login-panel="wechat" hidden>
        <p class="wechat-tip">在微信客户端内可一键授权，在电脑上可使用微信扫码登录。</p>
        <button class="btn btn-block wechat-btn" id="wechat-login-btn" type="button">微信登录</button>
      </div>

      <p class="form-error" id="login-error" role="alert" ${state.authNotice ? '' : 'hidden'}>${escapeHtml(state.authNotice || '')}</p>
      <p class="login-tip">验证码登录无需设置密码，首次验证会自动创建账号。</p>
      ${isLocal ? '<p class="login-tip login-tip-warn">当前是本地预览环境，第三方登录与验证码登录需要在已发布的线上域名中完成。</p>' : ''}
      <a class="login-back" href="#/">← 返回首页</a>
    </div>
  </section>`;

  bindLoginEvents();
  switchLoginTab(activeTab, false);
}

function renderNotFound(message) {
  document.title = `页面不存在 · ${SITE.title}`;
  app().innerHTML = `<section class="container narrow section">
    <div class="not-found">
      <p class="not-found-code">404</p>
      <h1 class="not-found-title">${escapeHtml(message || '页面走丢了')}</h1>
      <p class="not-found-desc">你访问的内容不存在，或者已经被删除。</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#/">回到首页</a>
        <a class="btn" href="#/about">关于本站</a>
      </div>
    </div>
  </section>`;
}

function renderRouteError(message) {
  app().innerHTML = `<section class="container narrow section">
    <div class="state-card">
      <div class="state-icon">!</div>
      <h1 class="state-title">页面加载失败</h1>
      <p class="state-desc">${escapeHtml(message || '请稍后重试。')}</p>
      <button class="btn btn-primary" type="button" id="retry-route">重新加载</button>
    </div>
  </section>`;
  document.getElementById('retry-route')?.addEventListener('click', () => renderRoute());
}

function renderSdkFailure() {
  app().innerHTML = `<section class="container narrow section">
    <div class="state-card">
      <div class="state-icon">!</div>
      <h1 class="state-title">云服务脚本加载失败</h1>
      <p class="state-desc">登录与数据服务未能加载。请检查网络连接后刷新页面重试。</p>
      <button class="btn btn-primary" type="button" id="reload-page">刷新页面</button>
    </div>
  </section>`;
  document.getElementById('reload-page')?.addEventListener('click', () => location.reload());
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  setupStaticEvents();

  if (!sdkReady || !cloud) {
    renderSdkFailure();
    return;
  }

  try {
    await bootAuth();
    await refreshRoles();
  } catch (error) {
    console.error('[blog] boot failed', error);
  }

  updateHeader();
  window.addEventListener('hashchange', renderRoute);
  await renderRoute();
}

boot();

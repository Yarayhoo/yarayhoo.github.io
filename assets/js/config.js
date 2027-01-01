/**
 * 应用公开配置。
 * 以下三个字段来自云服务开通时返回的 publicConfig，仅用于初始化前端 SDK，可安全公开。
 */
export const PUBLIC_CONFIG = {
  endpoint: 'https://yarayhoo-blog.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_hXRJPI9IEW7nMTSjGCyEJ8_S0GkIYqbyOig8rFxMc9kmk35qIv6Zdu6',
};

export const SITE = {
  title: 'Yarayhoo',
  tagline: '写代码，也写字。',
  description: 'Yarayhoo 的个人博客，记录技术、阅读与生活里值得留下的思考。',
  author: 'Yarayhoo',
  github: 'https://github.com/Yarayhoo',
};

export const PAGE_SIZE = 6;

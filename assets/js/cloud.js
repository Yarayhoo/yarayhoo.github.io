/** 初始化唯一的云服务客户端（Auth / Database 共用） */
import { PUBLIC_CONFIG } from './config.js';

const sdk = typeof window !== 'undefined' ? window.WorkBuddyCloud : undefined;

export const cloud =
  sdk && typeof sdk.createWorkBuddyCloud === 'function'
    ? sdk.createWorkBuddyCloud({
        endpoint: PUBLIC_CONFIG.endpoint,
        oauthRelayBaseUrl: PUBLIC_CONFIG.oauthRelayBaseUrl,
        publishableKey: PUBLIC_CONFIG.publishableKey,
      })
    : null;

export const sdkReady = Boolean(cloud);

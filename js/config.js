/**
 * アプリケーション設定
 *
 * 環境変数の優先順位：
 * 1. window.__CONFIG__ グローバル変数（Vercelスクリプトタグから注入）
 * 2. ここで定義されたデフォルト値
 *
 * このファイルは .gitignore に登録されています
 * ローカル開発時は、このファイルに個人情報を記載してください
 */

import { ENV_CONFIG } from './env-config.generated.js';

const sha256Hex = async (text) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Google ログインを許可するメールアドレスかを判定する
 * 設定ファイルは誰でも読めるため、実値ではなくハッシュと照合する
 * 許可するアドレスが未設定のときは、すべて拒否する
 * @param {string} email
 * @returns {Promise<boolean>}
 */
export async function isAllowedGoogleEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;

  // Vercel等の注入用
  const injected = typeof window !== 'undefined' && window.__CONFIG__?.ALLOWED_GOOGLE_EMAIL;
  if (injected) return normalized === injected.trim().toLowerCase();

  const allowedHash = ENV_CONFIG.APP.ALLOWED_GOOGLE_EMAIL_SHA256;
  return !!allowedHash && (await sha256Hex(normalized)) === allowedHash;
}

// AI Config - 共有APIキーの解決
//
// 共有キーは配信していない。ビルドで埋め込むと誰でも抽出できるため、
// scripts/generate-config.js は AI のキーを書き出さない。
// ここは空文字を返し、ユーザー自身のAPIキー入力 or ローカル分析に
// フォールバックする。共有キーを復活させるときは、サーバー側の中継を使うこと。

let cachedKeys = null;

async function loadGeneratedKeys() {
  if (cachedKeys !== null) return cachedKeys;

  try {
    const mod = await import(/* @vite-ignore */ "./env-config.generated.js");
    cachedKeys = mod.ENV_CONFIG.AI.sharedKeys || {};
    console.log("[ai-config] Loaded shared keys from env-config.generated.js");
  } catch (e) {
    // ファイル未生成時は空で動作させる
    console.log("[ai-config] env-config.generated.js not found, using empty shared keys");
    cachedKeys = {};
  }

  return cachedKeys;
}

// 同期アクセス用にモジュール読み込み時に一度だけフェッチ
const keysPromise = loadGeneratedKeys();
let syncKeys = {};
keysPromise.then((k) => {
  syncKeys = k;
});

/**
 * 指定プロバイダーの共有キーを取得（同期）
 */
export function getSharedKey(providerId) {
  return syncKeys[providerId] || "";
}

/**
 * 共有キーが設定されているか判定
 */
export function hasSharedKey(providerId) {
  return !!getSharedKey(providerId);
}

/**
 * 初期化完了を待つ (UI初期描画前に呼ぶと確実)
 */
export async function ensureSharedKeysLoaded() {
  await keysPromise;
}

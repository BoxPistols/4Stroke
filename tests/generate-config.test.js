import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildConfigSource } from "../scripts/generate-config.js";

const DUMMY_ENV = {
  GEMINI_API_KEY: "dummy-gemini-key",
  OPENAI_API_KEY: "dummy-openai-key",
  ANTHROPIC_API_KEY: "dummy-anthropic-key",
  ALLOWED_GOOGLE_EMAIL: "Owner@example.com",
  ACTIVE_AI_PROVIDER: "openai",
};
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

describe("配信する設定ファイルの生成", () => {
  it("AIのAPIキーとメールアドレスの実値を含まない", () => {
    const source = buildConfigSource(DUMMY_ENV);
    expect(source).not.toMatch(/dummy-/);
    expect(source).not.toMatch(/owner@example\.com/i);
  });

  it("照合用のハッシュ、既定のプロバイダー、Firebaseの設定は書き出す", () => {
    const source = buildConfigSource({ ...DUMMY_ENV, FIREBASE_PROJECT_ID: "example-project" });
    expect(source).toContain(sha256("owner@example.com"));
    expect(source).toContain('defaultProvider: "openai"');
    expect(source).toContain('projectId: "example-project"');
  });
});

describe("isAllowedGoogleEmail", () => {
  const load = async (hash) => {
    vi.resetModules();
    vi.doMock("../js/env-config.generated.js", () => ({
      ENV_CONFIG: { APP: { ALLOWED_GOOGLE_EMAIL_SHA256: hash } },
    }));
    return (await import("../js/config.js")).isAllowedGoogleEmail;
  };
  afterEach(() => {
    vi.doUnmock("../js/env-config.generated.js");
    delete window.__CONFIG__;
  });

  it("許可したアドレスだけを通す", async () => {
    const isAllowed = await load(sha256("owner@example.com"));
    expect(await isAllowed("owner@example.com")).toBe(true);
    expect(await isAllowed("Owner@Example.com")).toBe(true);
    expect(await isAllowed("other@example.com")).toBe(false);
    expect(await isAllowed(null)).toBe(false);
  });

  it("許可するアドレスが未設定なら、すべて拒否する", async () => {
    const isAllowed = await load("");
    expect(await isAllowed("owner@example.com")).toBe(false);
    expect(await isAllowed("")).toBe(false);
  });

  it("window.__CONFIG__ の指定を優先する", async () => {
    const isAllowed = await load(sha256("owner@example.com"));
    window.__CONFIG__ = { ALLOWED_GOOGLE_EMAIL: "injected@example.com" };
    expect(await isAllowed("injected@example.com")).toBe(true);
    expect(await isAllowed("owner@example.com")).toBe(false);
  });
});

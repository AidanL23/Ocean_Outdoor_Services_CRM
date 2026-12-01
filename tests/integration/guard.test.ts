import { describe, expect, it } from "vitest";
import { checkTestEnv } from "./guard";

const REF = "abcdefghij0123456789";
const OTHER_REF = "zzzzzzzzzz0123456789";
const allowed = [REF];
const testEnv = {
  TEST_SUPABASE_URL: `https://${REF}.supabase.co`,
  TEST_SUPABASE_SERVICE_ROLE_KEY: "test-key",
};
const devEnv = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${OTHER_REF}.supabase.co`,
  SUPABASE_SERVICE_ROLE_KEY: "dev-key",
};

describe("checkTestEnv", () => {
  it("returns the URL and key for an allowed test project", () => {
    expect(checkTestEnv(testEnv, [devEnv], allowed)).toEqual({
      url: `https://${REF}.supabase.co`,
      key: "test-key",
    });
  });

  it("trims spaces and a trailing slash", () => {
    const env = {
      TEST_SUPABASE_URL: ` https://${REF}.supabase.co/ `,
      TEST_SUPABASE_SERVICE_ROLE_KEY: " test-key ",
    };
    expect(checkTestEnv(env, [], allowed)).toEqual({
      url: `https://${REF}.supabase.co`,
      key: "test-key",
    });
  });

  it("works without any app settings (e.g. in CI)", () => {
    expect(() => checkTestEnv(testEnv, [{}], allowed)).not.toThrow();
  });

  it.each([
    ["URL missing", { ...testEnv, TEST_SUPABASE_URL: undefined }],
    ["URL blank", { ...testEnv, TEST_SUPABASE_URL: "  " }],
    ["key missing", { ...testEnv, TEST_SUPABASE_SERVICE_ROLE_KEY: undefined }],
    ["key blank", { ...testEnv, TEST_SUPABASE_SERVICE_ROLE_KEY: "" }],
  ])("rejects: %s", (_label, env) => {
    expect(() => checkTestEnv(env, [devEnv], allowed)).toThrow(/need TEST_SUPABASE_URL/);
  });

  it.each([
    `https://${REF}.supabase.co/rest/v1/`,
    `http://${REF}.supabase.co`,
    `https://${REF}.example.com`,
    "https://short.supabase.co",
    "not a url",
  ])("rejects a malformed URL: %s", (url) => {
    expect(() =>
      checkTestEnv({ ...testEnv, TEST_SUPABASE_URL: url }, [devEnv], allowed)
    ).toThrow(/must look like/);
  });

  it("rejects a project that is not on the allow-list", () => {
    const env = { ...testEnv, TEST_SUPABASE_URL: `https://${OTHER_REF}.supabase.co` };
    expect(() => checkTestEnv(env, [], allowed)).toThrow(/not on the test allow-list/);
  });

  it("rejects the app's own database URL, even if allow-listed by mistake", () => {
    const sameUrl = { ...devEnv, NEXT_PUBLIC_SUPABASE_URL: `https://${REF}.supabase.co/` };
    expect(() => checkTestEnv(testEnv, [sameUrl], allowed)).toThrow(/app's own database/);
  });

  it("rejects the app's own key", () => {
    const sameKey = { ...devEnv, SUPABASE_SERVICE_ROLE_KEY: "test-key" };
    expect(() => checkTestEnv(testEnv, [{}, sameKey], allowed)).toThrow(/app's own key/);
  });

  it("only allows the real test project by default", () => {
    expect(() => checkTestEnv(testEnv, [])).toThrow(/not on the test allow-list/);
  });
});

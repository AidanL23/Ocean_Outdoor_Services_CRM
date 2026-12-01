// Safety guard for integration tests (docs/test-plan.md section 3).
// Integration tests write to and delete from a real database, so they may only run
// against the test project. Anything doubtful fails before a single test runs.

/** Supabase project refs that integration tests may run against. Never dev or a client's. */
export const ALLOWED_TEST_PROJECT_REFS = ["hhuurggodtlqfjqnowzo"];

type Env = Record<string, string | undefined>;

/**
 * Returns the test project's URL and key, or throws if they are missing, not on the
 * allow-list, or the same as any of the app's own (dev) settings in `appEnvs`.
 */
export function checkTestEnv(
  testEnv: Env,
  appEnvs: Env[],
  allowedRefs: string[] = ALLOWED_TEST_PROJECT_REFS
): { url: string; key: string } {
  const url = testEnv.TEST_SUPABASE_URL?.trim();
  const key = testEnv.TEST_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "Integration tests need TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY " +
        "(in .env.test.local, or as CI secrets)."
    );
  }

  const ref = url.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/)?.[1];
  if (!ref) {
    throw new Error("TEST_SUPABASE_URL must look like https://<project-ref>.supabase.co");
  }
  if (!allowedRefs.includes(ref)) {
    throw new Error(
      `Supabase project ${ref} is not on the test allow-list (tests/integration/guard.ts). ` +
        "Integration tests only run against the test project."
    );
  }

  const normalisedUrl = `https://${ref}.supabase.co`;
  for (const app of appEnvs) {
    if (app.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "") === normalisedUrl) {
      throw new Error("TEST_SUPABASE_URL is the app's own database (.env.local). Refusing to run.");
    }
    if (app.SUPABASE_SERVICE_ROLE_KEY?.trim() === key) {
      throw new Error("TEST_SUPABASE_SERVICE_ROLE_KEY is the app's own key (.env.local). Refusing to run.");
    }
  }

  return { url: normalisedUrl, key };
}

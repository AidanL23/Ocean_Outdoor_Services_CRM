import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";
import { checkTestEnv } from "./tests/integration/guard";

// Integration tests (stage 3 of docs/test-plan.md): server actions against the TEST
// Supabase project. Run with `npm run test:int`. Unit tests use vitest.config.mts.

function readEnvFile(file: string): Record<string, string | undefined> {
  const path = fileURLToPath(new URL(file, import.meta.url));
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

// .env.test.local locally; CI secrets in process.env when the file doesn't exist.
const fileEnv = readEnvFile("./.env.test.local");
const testProject = checkTestEnv(
  {
    TEST_SUPABASE_URL: fileEnv.TEST_SUPABASE_URL ?? process.env.TEST_SUPABASE_URL,
    TEST_SUPABASE_SERVICE_ROLE_KEY:
      fileEnv.TEST_SUPABASE_SERVICE_ROLE_KEY ?? process.env.TEST_SUPABASE_SERVICE_ROLE_KEY,
  },
  // The app's own settings, which the test project must never match.
  [readEnvFile("./.env.local"), process.env]
);

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // `server-only` throws outside Next's server build; tests run the server code directly.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.int.test.ts"],
    setupFiles: ["tests/integration/setup.ts"],
    // lib/supabase/server.ts reads these, so the app's own code talks to the test project.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: testProject.url,
      SUPABASE_SERVICE_ROLE_KEY: testProject.key,
    },
    // One shared database: run files one at a time so their data never overlaps.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});

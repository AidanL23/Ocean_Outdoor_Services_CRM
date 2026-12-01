// Runs before every integration test file (vitest.integration.config.mts).
import { afterAll, vi } from "vitest";

// revalidatePath() needs a Next request; outside Next it only has to be a no-op.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

// redirect() ends a successful action; throw a marker the tests can recognise.
vi.mock("next/navigation", async () => {
  const { TestRedirect } = await import("./helpers");
  return {
    redirect: (url: string) => {
      throw new TestRedirect(url);
    },
  };
});

// Sweep rows left behind by a run that crashed before cleaning up. Only rows over an
// hour old, so a run going on elsewhere (e.g. CI) at the same time is left alone.
afterAll(async () => {
  const { deleteTestClients } = await import("./helpers");
  await deleteTestClients("TEST-", new Date(Date.now() - 60 * 60 * 1000));
});

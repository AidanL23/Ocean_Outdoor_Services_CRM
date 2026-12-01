import { describe, expect, it } from "vitest";
import { keepOnError } from "./form-state";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

describe("keepOnError", () => {
  it("adds the submitted values to a failed result", async () => {
    const result = await keepOnError(
      Promise.resolve({ error: "Enter a quantity above 0.", saved: false }),
      form({ description: "Mulch", qty: "0" })
    );
    expect(result).toEqual({
      error: "Enter a quantity above 0.",
      saved: false,
      values: { description: "Mulch", qty: "0" },
    });
  });

  it("returns a successful result unchanged", async () => {
    const ok = { error: null, saved: true };
    expect(await keepOnError(Promise.resolve(ok), form({ qty: "1" }))).toBe(ok);
  });

  it("lets a thrown error (e.g. a redirect) through", async () => {
    await expect(keepOnError(Promise.reject(new Error("NEXT_REDIRECT")), form({}))).rejects.toThrow(
      "NEXT_REDIRECT"
    );
  });
});

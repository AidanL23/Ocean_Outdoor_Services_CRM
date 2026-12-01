import { describe, expect, it } from "vitest";
import { listJoin, plural } from "./utils";

describe("plural", () => {
  it("uses the singular for 1 only", () => {
    expect(plural(1, "job")).toBe("1 job");
    expect(plural(0, "job")).toBe("0 jobs");
    expect(plural(3, "job")).toBe("3 jobs");
  });

  it("takes an irregular plural", () => {
    expect(plural(2, "property", "properties")).toBe("2 properties");
    expect(plural(1, "property", "properties")).toBe("1 property");
  });
});

describe("listJoin", () => {
  it("joins with commas and a final 'and'", () => {
    expect(listJoin(["a", "b", "c"])).toBe("a, b and c");
    expect(listJoin(["a", "b"])).toBe("a and b");
    expect(listJoin(["a"])).toBe("a");
  });

  it("skips empty items, giving '' when none are left", () => {
    expect(listJoin([0, "a", false, null, undefined, "", "b"])).toBe("a and b");
    expect(listJoin([0, false])).toBe("");
  });
});

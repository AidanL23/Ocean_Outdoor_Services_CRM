import { describe, expect, it } from "vitest";
import { projectNumberLabel } from "./number";

describe("projectNumberLabel", () => {
  it("prefixes P", () => {
    expect(projectNumberLabel(1087)).toBe("P1087");
  });
});

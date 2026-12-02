import { describe, expect, it } from "vitest";
import {
  CLOSED_JOB_STATUSES,
  JOB_STATUSES,
  isJobStatus,
  parseJobStatus,
} from "./status";

describe("job statuses", () => {
  it("matches the database CHECK list", () => {
    expect(JOB_STATUSES.map((s) => s.value)).toEqual([
      "estimate",
      "scheduled",
      "in_progress",
      "completed",
      "invoiced",
      "archived",
    ]);
  });

  it("only lists known statuses as closed", () => {
    expect(CLOSED_JOB_STATUSES.every(isJobStatus)).toBe(true);
    expect(CLOSED_JOB_STATUSES).toContain("archived");
  });

  it("parses valid statuses and rejects others", () => {
    expect(parseJobStatus("archived")).toBe("archived");
    expect(() => parseJobStatus("done")).toThrow("Invalid project status");
    expect(() => parseJobStatus(null)).toThrow("Invalid project status");
  });
});

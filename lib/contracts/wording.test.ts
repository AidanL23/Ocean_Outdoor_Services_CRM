import { describe, expect, it } from "vitest";
import { unknownPlaceholders } from "@/lib/documents/wording";
import { CONTRACT_PLACEHOLDER_KEYS, textBlocks } from "./wording";

describe("textBlocks", () => {
  it("makes lines starting with - or • bullets, and keeps other lines as paragraphs", () => {
    expect(textBlocks("Intro:\n- One\n• Two\n\nAfter.\nSame paragraph.")).toEqual([
      { kind: "paragraph", text: "Intro:" },
      { kind: "bullets", items: ["One", "Two"] },
      { kind: "paragraph", text: "After.\nSame paragraph." },
    ]);
  });

  it("starts a new list after a blank line, and is empty for blank text", () => {
    expect(textBlocks("- A\n\n- B")).toEqual([
      { kind: "bullets", items: ["A"] },
      { kind: "bullets", items: ["B"] },
    ]);
    expect(textBlocks(" \n\n")).toEqual([]);
  });

  it("doesn't take a dash without a space, like -5%, as a bullet", () => {
    expect(textBlocks("-5% off")).toEqual([{ kind: "paragraph", text: "-5% off" }]);
  });
});

describe("contract placeholders", () => {
  it("are checked against the contract's own list", () => {
    expect(unknownPlaceholders("{company_name} {service_type} {deposit}", CONTRACT_PLACEHOLDER_KEYS)).toEqual(["deposit"]);
  });
});

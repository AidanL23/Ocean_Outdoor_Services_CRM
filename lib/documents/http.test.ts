import { describe, expect, it } from "vitest";
import { contentDisposition } from "./http";

describe("contentDisposition", () => {
  it("opens inline or downloads, with the real name in filename*", () => {
    expect(contentDisposition("P1061 Invoice - Fire Pit & Clean Up.pdf", true)).toBe(
      `attachment; filename="P1061 Invoice - Fire Pit & Clean Up.pdf"; filename*=UTF-8''P1061%20Invoice%20-%20Fire%20Pit%20%26%20Clean%20Up.pdf`
    );
    expect(contentDisposition("a.pdf", false)).toMatch(/^inline; /);
  });

  it("keeps the plain filename ASCII and free of quotes", () => {
    expect(contentDisposition('Café "x".pdf', true)).toMatch(/filename="Caf_ _x_.pdf"/);
    expect(contentDisposition("Café.pdf", true)).toMatch(/filename\*=UTF-8''Caf%C3%A9\.pdf$/);
  });
});

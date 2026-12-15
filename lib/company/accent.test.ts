import { describe, expect, it } from "vitest";
import { accentError, accentShades, contrast, DEFAULT_ACCENT, normaliseAccent } from "./accent";

const ROBBIE = "#4567e4";

describe("contrast", () => {
  it("is 21 for black on white and 1 for a colour on itself, either way round", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21);
    expect(contrast(ROBBIE, ROBBIE)).toBe(1);
  });
});

describe("accentError", () => {
  it.each([DEFAULT_ACCENT, ROBBIE, "#0070c0", "#000000"])("accepts %s", (hex) => {
    expect(accentError(hex)).toBeNull();
  });

  it("accepts a colour typed in capitals with spaces, once normalised", () => {
    expect(normaliseAccent(" #4567E4 ")).toBe(ROBBIE);
  });

  it.each(["", "4567e4", "#456", "#4567e", "#4567e4f", "#4567eg", "blue", "#4567e4;}"])("rejects %j as a colour", (value) => {
    expect(accentError(value)).toMatch(/^Enter a colour/);
  });

  it("refuses a colour too pale for white text, with its contrast", () => {
    expect(accentError("#38bdf8")).toMatch(/^Too pale: .* only 2\.1:1/);
    expect(accentError("#ffffff")).toMatch(/only 1\.0:1/);
  });

  it("never shows a refused colour's contrast as the 4.5 needed", () => {
    // Greys either side of the limit: #767676 is 4.54:1, #777777 is 4.48:1.
    expect(accentError("#767676")).toBeNull();
    expect(accentError("#777777")).toMatch(/only 4\.4:1/);
  });
});

describe("accentShades", () => {
  it("keeps links in the colour itself when it reads on pale grey", () => {
    expect(accentShades(DEFAULT_ACCENT).link).toBe(DEFAULT_ACCENT);
  });

  it("darkens links only as far as needed", () => {
    const { link } = accentShades(ROBBIE);
    expect(link).not.toBe(ROBBIE);
    expect(contrast(link, "#f1f5f9")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(link, "#f1f5f9")).toBeLessThan(4.7);
  });

  it.each([DEFAULT_ACCENT, ROBBIE, "#767676", "#000000"])("gives %s a hover no lighter than it and a tint black text reads on", (hex) => {
    const { hover, tint } = accentShades(hex);
    expect(contrast(hover, "#ffffff")).toBeGreaterThanOrEqual(contrast(hex, "#ffffff"));
    expect(contrast(tint, "#000000")).toBeGreaterThan(7);
  });
});

describe("accentShades: sidebar and lead panel (Phase 8e)", () => {
  it.each([DEFAULT_ACCENT, ROBBIE, "#047857", "#9a3412", "#767676", "#000000"])(
    "gives %s a sidebar its white and pale menu text reads on",
    (hex) => {
      const { sidebar } = accentShades(hex);
      expect(contrast(sidebar, "#ffffff")).toBeGreaterThanOrEqual(14);
      // The menu's other links are pale grey-blue, not white.
      expect(contrast(sidebar, "#d5dbea")).toBeGreaterThanOrEqual(7);
    }
  );

  it("keeps the sidebar a shade of the colour, not plain black", () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(accentShades(ROBBIE).sidebar.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
  });

  it.each([DEFAULT_ACCENT, ROBBIE, "#767676", "#000000"])("gives %s a lead panel dark text and links read on", (hex) => {
    const { panel, panelEdge, link } = accentShades(hex);
    expect(contrast(panel, "#0f172a")).toBeGreaterThan(14);
    expect(contrast(panel, "#475569")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(link, panel)).toBeGreaterThanOrEqual(4.5);
    // The border is darker than the panel, so the panel stands out on the grey page.
    expect(contrast(panelEdge, "#ffffff")).toBeGreaterThan(contrast(panel, "#ffffff"));
  });
});

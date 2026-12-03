import { describe, expect, it } from "vitest";
import { parseContractWordingForm } from "./input";

const form = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

describe("parseContractWordingForm", () => {
  it("keeps each field trimmed, with plain line breaks, and blank as blank", () => {
    const parsed = parseContractWordingForm(form({ overview_text: "  {company_name} offers\r\n- mowing  ", footer_text: "" }));
    expect(parsed.ok && parsed.value.overview_text).toBe("{company_name} offers\n- mowing");
    expect(parsed.ok && parsed.value.footer_text).toBe("");
    expect(parsed.ok && Object.keys(parsed.value)).toHaveLength(8);
  });

  it("reads the settings' field names with settings", () => {
    const parsed = parseContractWordingForm(form({ contract_billing_text: "Billed monthly." }), { settings: true });
    expect(parsed.ok && parsed.value.billing_text).toBe("Billed monthly.");
  });

  it("refuses an unknown placeholder, naming the field", () => {
    expect(parseContractWordingForm(form({ pet_waste_text: "A {deposit} fee" }))).toEqual({
      ok: false,
      error: "The pet waste fee policy has an unknown placeholder: {deposit}.",
    });
  });
});

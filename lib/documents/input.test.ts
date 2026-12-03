import { describe, expect, it } from "vitest";
import {
  estimateStatusChangeError,
  parseDocumentDetailsForm,
  parsePaymentForm,
  parseWordingSettingsForm,
} from "./input";

const form = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

const base = { invoice_date: "2026-09-15", due_date: "2026-09-30", tax_rate: "0" };

describe("parseDocumentDetailsForm", () => {
  it("parses an estimate's amounts and wording", () => {
    const parsed = parseDocumentDetailsForm(
      form({
        ...base,
        title: " Fire Pit ",
        summary: "Line one\r\n\r\nLine two",
        allowance_amount: "$1,030",
        deposit_amount: "3305",
        deposit_description: "Materials",
        payment_terms_text: "A {deposit} deposit.",
        payment_method_text: "Zelle",
      }),
      "estimate"
    );
    expect(parsed).toEqual({
      ok: true,
      value: {
        title: "Fire Pit",
        summary: "Line one\n\nLine two",
        invoice_date: "2026-09-15",
        due_date: "2026-09-30",
        tax_rate: 0,
        payment_method_text: "Zelle",
        allowance_amount: 1030,
        deposit_amount: 3305,
        deposit_description: "Materials",
        allowance_text: null,
        payment_terms_text: "A {deposit} deposit.",
        approval_text: null,
      },
    });
  });

  it("treats a blank or zero allowance or deposit as none", () => {
    const parsed = parseDocumentDetailsForm(form({ ...base, allowance_amount: "", deposit_amount: "0" }), "estimate");
    expect(parsed.ok && parsed.value).toMatchObject({ allowance_amount: null, deposit_amount: null });
  });

  it("rejects a bad amount, an unknown placeholder or a good-until date before the date", () => {
    expect(parseDocumentDetailsForm(form({ ...base, deposit_amount: "-5" }), "estimate")).toMatchObject({ ok: false });
    expect(parseDocumentDetailsForm(form({ ...base, approval_text: "{deposti}" }), "estimate")).toEqual({
      ok: false,
      error: "The approval and scheduling text has an unknown placeholder: {deposti}.",
    });
    expect(parseDocumentDetailsForm(form({ ...base, due_date: "2026-09-01" }), "estimate")).toEqual({
      ok: false,
      error: "The good-until date can't be before the estimate date.",
    });
  });

  it("an invoice keeps its message and ignores estimate fields", () => {
    const parsed = parseDocumentDetailsForm(form({ ...base, message: "Thanks!", deposit_amount: "100" }), "invoice");
    expect(parsed.ok && parsed.value).toEqual({
      title: null,
      summary: null,
      invoice_date: "2026-09-15",
      due_date: "2026-09-30",
      tax_rate: 0,
      payment_method_text: null,
      message: "Thanks!",
    });
  });

  it("rejects a blank tax rate (gap G2)", () => {
    expect(parseDocumentDetailsForm(form({ ...base, tax_rate: "" }), "invoice")).toMatchObject({ ok: false });
  });
});

describe("estimateStatusChangeError", () => {
  it("allows any change to another known status", () => {
    expect(estimateStatusChangeError("draft", "accepted")).toBeNull();
    expect(estimateStatusChangeError("declined", "accepted")).toBeNull();
    expect(estimateStatusChangeError("sent", "sent")).toMatch(/already/);
    expect(estimateStatusChangeError("sent", "paid")).toMatch(/Unknown/);
  });
});

describe("parsePaymentForm", () => {
  it("parses a payment", () => {
    expect(parsePaymentForm(form({ payment_date: "2026-09-24", amount: "$3,305", method: "Zelle" }))).toEqual({
      ok: true,
      value: { payment_date: "2026-09-24", amount: 3305, method: "Zelle", note: null },
    });
  });

  it("needs a date and an amount above 0", () => {
    expect(parsePaymentForm(form({ amount: "10" }))).toMatchObject({ ok: false });
    expect(parsePaymentForm(form({ payment_date: "2026-09-24", amount: "0" }))).toMatchObject({ ok: false });
  });
});

describe("parseWordingSettingsForm", () => {
  it("keeps the wording and checks its placeholders, but not the invoice message's", () => {
    expect(parseWordingSettingsForm(form({ estimate_approval_text: "{payment_method}", invoice_message: "{hi}" }))).toEqual({
      ok: true,
      value: {
        estimate_allowance_text: "",
        estimate_payment_terms_text: "",
        estimate_approval_text: "{payment_method}",
        invoice_message: "{hi}",
      },
    });
    expect(parseWordingSettingsForm(form({ estimate_payment_terms_text: "{balanse}" }))).toMatchObject({ ok: false });
  });
});

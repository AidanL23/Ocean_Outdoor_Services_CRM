// Robbie's 1061 fire pit estimate and invoice (the V4 reference PDFs), for the unit tests.

import type { Company, DocumentLineRow, DocumentRow } from "./model";

export const COMPANY: Company = {
  name: "Ocean Outdoor Services",
  address: "Wilmington, North Carolina 28405",
  phone: "(910) 442-8514",
  email: "oceanoutdoorservices@gmail.com",
  logo: null,
  accent: "#4567e4",
};

export const ADDRESS = "1 Cowrie Lane, Wrightsville Beach, NC 28480";
export const CLIENT = "Mr. & Mrs. Van Dessel";

const SUMMARY =
  "Removal of the designated lawn area and installation of a properly excavated and graded fire pit area with an aggregate base, matching decorative stone, metal edging, adjacent landscape-bed improvements, and final site restoration.";

const lump = (description: string, amount: number): DocumentLineRow => ({
  line_date: null,
  description,
  qty: 1,
  unit_price: amount,
  discount_pct: 0,
});

export const ESTIMATE_1061: DocumentRow = {
  document_type: "estimate",
  number: "P1061",
  title: "Fire Pit Area Installation",
  summary: SUMMARY,
  invoice_date: "2026-09-15",
  due_date: "2026-09-30",
  tax_rate: 0,
  allowance_amount: 1030,
  deposit_amount: 3305,
  deposit_description: "Materials and Equipment Rental",
  allowance_text:
    "The expected project price is {expected_price}, based on the site conditions currently known.\n\nOnly actual, approved contingency costs will be added, up to a maximum of {allowance}. The project will not exceed {max_price} unless a separate written change order is approved.",
  payment_terms_text:
    "A {deposit} scheduling deposit is due upon acceptance.\n\nThe remaining base balance of {balance} is due upon project completion.",
  approval_text: "Once approved, please send the {deposit} deposit by {payment_method}.",
  payment_method_text: "Zelle to OceanOutdoorServices@gmail.com",
  message: null,
};

export const ESTIMATE_1061_LINES: DocumentLineRow[] = [
  lump("Site Preparation, Installation and Project Management", 3200),
  lump("Materials", 2600),
  lump("Removal and Disposal", 360),
  lump("Equipment Rental", 705),
];

export const INVOICE_1061: DocumentRow = {
  ...ESTIMATE_1061,
  document_type: "invoice",
  title: "Fire Pit Area Installation & Clean Up",
  summary: `${SUMMARY}\n\nAdditional clean-up and disposal services were provided on 10/14/2026.`,
  invoice_date: "2026-10-26",
  due_date: "2026-11-05",
  allowance_amount: null,
  deposit_amount: null,
  deposit_description: null,
  allowance_text: null,
  payment_terms_text: null,
  approval_text: null,
};

export const INVOICE_1061_LINES: DocumentLineRow[] = [
  lump("Installation, Labor & Project Overhead", 3200),
  lump("Materials", 2600),
  lump("Removal and Disposal", 360),
  lump("Equipment Rental", 705),
  lump("Additional Clean Up", 600),
];

export const DEPOSIT_1061 = { payment_date: "2026-09-24", amount: 3305, is_deposit: true };

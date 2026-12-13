// Robbie's 702 Orange St lawn maintenance contract (2026 V1), for the unit tests: every other
// Tuesday from March 3 to October 27, 2026 at $65, billed over 8 months.

import { addDays } from "@/lib/agreements/schedule";
import type { Company } from "@/lib/documents/model";
import type { ContractAgreement, ContractPart, ContractVisit } from "./model";
import type { ContractWording } from "./wording";

export const COMPANY: Company = {
  name: "Ocean Outdoor Services LLC",
  address: "Wilmington, North Carolina 28405",
  phone: "910-442-8514",
  email: "Oceanoutdoorservices@gmail.com",
  logo: null,
  accent: "#4567e4",
};

export const AGREEMENT_702: ContractAgreement = {
  billing_type: "flat_monthly",
  start_date: "2026-03-01",
  end_date: "2026-10-31",
  billing_months: 8,
  monthly_price: 146,
  price_per_visit: null,
  service_areas: null,
};

export const PARTS_702: ContractPart[] = [{ start_date: "2026-03-03", end_date: "2026-10-31", interval_weeks: 2 }];

/** 18 visits, every other Tuesday from March 3 to October 27. */
export const VISITS_702: ContractVisit[] = Array.from({ length: 18 }, (_, i) => ({
  visit_date: addDays("2026-03-03", i * 14),
  price: 65,
  status: "planned",
}));

export const TASKS_702 = [
  "Mowing of lawn in front and side of the property",
  "Edging although sidewalk and edges of lawn",
  "Trimming of areas that are not reached by the mower, bamboo, and hysteria",
  "Blowing of trimming and clipping from sidewalk and street",
];

/** The migration 009 defaults (in full), with Robbie's name in the contact block. */
export const WORDING_702: ContractWording = {
  overview_text:
    "{company_name} is pleased to submit this proposal for {service_type} services. Our goal is to keep your property healthy, well-manicured, and visually appealing throughout the year. We will provide service visits in alignment with the season in Eastern North Carolina. Each visit will include mowing, edging, trimming, and blowing to ensure your lawn and surrounding areas are neat and well-maintained.",
  objective_text:
    "- To maintain a natural, healthy, and clean property",
  billing_text:
    "*Billing occurs at the end of the month for the per month amount and any other services or materials provided",
  additional_services_text:
    "10% discount rate of normal service cost:\n- Planting\n- Sod Installation\n- Tree Work\n- Mulch\n- Shrub Removal/Installation\n- Interior or Outside Structure Demolition\n- Junk Removal\n- General Service Work\n- Storm Damage",
  pet_waste_text:
    "For the health and safety of our team, as well as the cleanliness of our equipment and materials, we respectfully require that all pet waste be removed from the service area prior to our arrival. In the event that a crew member steps in or equipment comes into contact with pet waste during service, a $20 Pet Waste Cleaning Fee will be applied to the invoice. Pet waste not only creates an unsanitary work environment, but can also transfer onto our tools, machinery, and vehicles, potentially spreading to other properties we service. While we hope to never have to apply this fee, it is necessary to maintain a clean, safe, and professional standard for all our clients and staff.",
  contact_text:
    "(Contact with any questions or recommended changes with proposal)\nRobert Van Pelt – Owner/Manager\n{company_phone}\n{company_email}",
  footer_text:
    "This quote is good for 7 days.\nIf signed, the contract is valid for 12 months/1 Year.\nA fee of 10% will be added each month to any bill not paid within 15 days.",
  calendar_note_text:
    "*Weather permitting, services will be within one or two days of the highlighted scheduled day",
};

// Contract statuses. Keep in sync with agreement_contracts_status_check in
// supabase/migrations/009_contracts.sql.

export const CONTRACT_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
] as const;

export type ContractStatus = (typeof CONTRACT_STATUSES)[number]["value"];

export const DRAFT_CONTRACT_STATUS: ContractStatus = "draft";

export function isContractStatus(value: unknown): value is ContractStatus {
  return CONTRACT_STATUSES.some((s) => s.value === value);
}

export function contractStatusLabel(value: string): string {
  return CONTRACT_STATUSES.find((s) => s.value === value)?.label ?? value;
}

/** Why the contract can't move to `next`, or null if it can (any other known status). */
export function contractStatusChangeError(current: string, next: unknown): string | null {
  if (!isContractStatus(next)) return "Unknown status.";
  if (next === current) return `This contract is already ${contractStatusLabel(next).toLowerCase()}.`;
  return null;
}

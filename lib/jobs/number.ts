// Project numbers (Phase 5): the database gives every project one (migration 006).

/** A project's number as shown: P1087. */
export function projectNumberLabel(projectNumber: number): string {
  return `P${projectNumber}`;
}

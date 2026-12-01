export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/** "1 job", "3 jobs", "2 properties". */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Joins the non-empty items as "a", "a and b" or "a, b and c". */
export function listJoin(items: Array<string | false | null | undefined | 0>): string {
  const kept = items.filter((item): item is string => typeof item === "string" && item !== "");
  if (kept.length <= 1) return kept[0] ?? "";
  return `${kept.slice(0, -1).join(", ")} and ${kept[kept.length - 1]}`;
}

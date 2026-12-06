import { PLACEHOLDERS } from "@/lib/documents/wording";

/** The {placeholders} the standard wording can use, folded away until opened. */
export function PlaceholderHelp({
  placeholders = PLACEHOLDERS,
}: {
  /** The estimate placeholders, or a contract's. */
  placeholders?: readonly { key: string; help: string }[];
}) {
  return (
    <details className="mb-4 text-xs text-slate-600">
      <summary className="cursor-pointer py-3.5 md:py-0">Placeholders filled in from each document&apos;s numbers</summary>
      <ul className="mt-1 space-y-0.5">
        {placeholders.map((p) => (
          <li key={p.key}>
            <code className="rounded bg-slate-100 px-1">{`{${p.key}}`}</code> {p.help}
          </li>
        ))}
      </ul>
    </details>
  );
}

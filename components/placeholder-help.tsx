import { PLACEHOLDERS } from "@/lib/documents/wording";

/** The {placeholders} the standard wording can use, folded away until opened. */
export function PlaceholderHelp() {
  return (
    <details className="mb-4 text-xs text-gray-600">
      <summary className="cursor-pointer">Placeholders filled in from each document&apos;s numbers</summary>
      <ul className="mt-1 space-y-0.5">
        {PLACEHOLDERS.map((p) => (
          <li key={p.key}>
            <code className="rounded bg-gray-100 px-1">{`{${p.key}}`}</code> {p.help}
          </li>
        ))}
      </ul>
    </details>
  );
}

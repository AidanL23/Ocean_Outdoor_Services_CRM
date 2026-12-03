import { formatDate } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export type SentDocument = { id: string; file_name: string; created_at: string };

/** PDFs saved as sent (newest first): each opens in the browser or downloads. */
export function SentDocuments({ files, empty = "No PDFs saved yet." }: { files: SentDocument[]; empty?: string }) {
  if (files.length === 0) return <p className="text-sm text-gray-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {files.map((f) => (
        <li key={f.id} className="flex items-start justify-between gap-3 text-sm">
          <a
            href={`/api/document-pdfs/${f.id}`}
            target="_blank"
            rel="noopener"
            className="font-medium text-emerald-700 hover:underline"
          >
            {f.file_name}
          </a>
          <span className="flex shrink-0 items-center gap-3 text-gray-500">
            {formatDate(calendarDate(new Date(f.created_at), APP_TIME_ZONE))}
            <a href={`/api/document-pdfs/${f.id}?download=1`} className="text-emerald-700 hover:underline">
              Download
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}

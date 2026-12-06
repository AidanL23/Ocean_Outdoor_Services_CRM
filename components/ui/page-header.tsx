import Link from "next/link";

/** "← Project P1087 Patio": back to the page this one belongs to. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-block py-3 text-[13px] text-primary hover:underline md:py-1.5">
      ← {children}
    </Link>
  );
}

/**
 * The top of a page: an optional back link, the title (28px) with status badges beside
 * it and details (meta) under it, and the page's buttons on the right.
 */
export function PageHeader({
  title,
  back,
  badges,
  meta,
  actions,
}: {
  title: React.ReactNode;
  back?: React.ReactNode;
  badges?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-bold leading-tight text-slate-900">{title}</h1>
            {badges}
          </div>
          {meta && <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

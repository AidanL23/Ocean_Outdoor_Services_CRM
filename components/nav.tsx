import Link from "next/link";
import { getBranding } from "@/lib/settings";
import { CompanyLogo } from "@/components/company-logo";
import { NavLinks } from "@/components/nav-links";

/**
 * The dark menu: company logo and name from settings, then the page links (down the side
 * on a laptop, behind a Menu button on a phone).
 */
export async function Nav() {
  const { name, logoPath } = await getBranding();
  return (
    <header className="shrink-0 bg-sidebar text-white md:w-52">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2 md:sticky md:top-0 md:block md:px-3 md:py-5">
        <Link href="/" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 font-bold text-white md:mb-4 md:px-3">
          {logoPath && (
            // Most logos are dark on a transparent background, so they sit on a light plate.
            <span className="shrink-0 rounded-md bg-white p-1">
              <CompanyLogo path={logoPath} className="h-7 w-auto max-w-28 object-contain" />
            </span>
          )}
          <span className="min-w-0">{name || "Company name not set"}</span>
        </Link>
        <NavLinks />
      </div>
    </header>
  );
}

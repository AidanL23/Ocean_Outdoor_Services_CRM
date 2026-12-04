import Link from "next/link";
import { getBranding } from "@/lib/settings";
import { CompanyLogo } from "@/components/company-logo";
import { NavLinks } from "@/components/nav-links";

/** The dark side menu: company logo and name from settings, then the page links. */
export async function Nav() {
  const { name, logoPath } = await getBranding();
  return (
    <header className="shrink-0 bg-sidebar text-white md:w-52">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-3 py-3 md:sticky md:top-0 md:block md:py-5">
        <Link href="/" className="flex items-center gap-2 px-3 font-bold text-white md:mb-4">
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

import Link from "next/link";
import { getBranding } from "@/lib/settings";
import { CompanyLogo } from "@/components/company-logo";
import { NavLinks } from "@/components/nav-links";

/**
 * The menu, in a very dark shade of the company colour: logo and name from settings, then
 * the page links (down the side on a laptop, behind a Menu button on a phone).
 */
export async function Nav() {
  const { name, logoPath } = await getBranding();
  return (
    <header className="shrink-0 bg-sidebar text-white md:w-52">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2 md:sticky md:top-0 md:block md:px-3 md:py-5">
        {/* On a laptop the logo sits above the name, with room to be seen. */}
        <Link
          href="/"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 font-bold leading-tight text-white md:mb-4 md:flex-col md:items-start md:px-3 md:text-[15px]"
        >
          {logoPath && (
            // Most logos are dark on a transparent background, so they sit on a light plate.
            <span className="shrink-0 rounded-lg bg-white p-1.5">
              <CompanyLogo path={logoPath} className="h-6 w-auto max-w-28 object-contain md:h-10 md:max-w-40" />
            </span>
          )}
          <span className="min-w-0">{name || "Company name not set"}</span>
        </Link>
        <NavLinks />
      </div>
    </header>
  );
}

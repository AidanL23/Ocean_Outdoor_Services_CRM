import Link from "next/link";
import { getBranding } from "@/lib/settings";
import { CompanyLogo } from "@/components/company-logo";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/clients", label: "Clients" },
  { href: "/projects", label: "Projects" },
  { href: "/estimates", label: "Estimates" },
  { href: "/invoices", label: "Invoices" },
  { href: "/settings", label: "Settings" },
];

export async function Nav() {
  const { name, logoPath } = await getBranding();
  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-gray-900">
          {logoPath && <CompanyLogo path={logoPath} className="h-8 w-auto max-w-32 object-contain" />}
          {name || "Company name not set"}
        </Link>
        <nav className="flex gap-4 text-sm font-medium text-gray-600">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-emerald-700">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

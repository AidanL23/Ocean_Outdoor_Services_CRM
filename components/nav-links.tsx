"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links: { href: string; label: string; also?: string[] }[] = [
  { href: "/", label: "Dashboard" },
  // Agreements and contracts are opened from a client, so they count as Clients.
  { href: "/clients", label: "Clients", also: ["/agreements", "/contracts"] },
  { href: "/projects", label: "Projects" },
  { href: "/estimates", label: "Estimates" },
  { href: "/invoices", label: "Invoices" },
  { href: "/settings", label: "Settings" },
];

/** The menu links; the section you're in is highlighted. */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1 md:flex-col">
      {links.map((link) => {
        const current =
          link.href === "/"
            ? pathname === "/"
            : [link.href, ...(link.also ?? [])].some((href) => pathname.startsWith(href));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center rounded-lg px-3",
              current ? "bg-primary font-semibold text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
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

/**
 * The menu links; the section you're in is highlighted. On a phone they're closed until
 * Menu is tapped, and close again on going to a page or pressing Escape.
 */
export function NavLinks() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedOn, setOpenedOn] = useState(pathname);
  const toggle = useRef<HTMLButtonElement>(null);

  // The layout stays mounted between pages, so a new address closes the menu.
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
    <button
      ref={toggle}
      type="button"
      aria-expanded={open}
      aria-controls="main-menu"
      onClick={() => setOpen(!open)}
      className="min-h-11 shrink-0 rounded-lg border border-slate-500 px-3.5 md:hidden"
    >
      Menu
    </button>
    <nav
      id="main-menu"
      aria-label="Main"
      className={cn("w-full flex-col gap-1 py-2 md:flex md:py-0", open ? "flex" : "hidden")}
    >
      {links.map((link) => {
        const current =
          link.href === "/"
            ? pathname === "/"
            : [link.href, ...(link.also ?? [])].some((href) => pathname.startsWith(href));
        return (
          <Link
            key={link.href}
            href={link.href}
            // Also closes it when the page tapped is the one already showing.
            onClick={() => setOpen(false)}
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
    </>
  );
}

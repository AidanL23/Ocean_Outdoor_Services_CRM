"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** A simple line icon for a menu link (Phase 8e): 18px, drawn in the link's colour. */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

const links: { href: string; label: string; icon: React.ReactNode; also?: string[] }[] = [
  { href: "/", label: "Dashboard", icon: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /> },
  {
    href: "/clients",
    label: "Clients",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
        <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4" />
        <path d="M18 14.3c2.1.8 3.5 2.8 3.5 5.7" />
      </>
    ),
    // Agreements and contracts are opened from a client, so they count as Clients.
    also: ["/agreements", "/contracts"],
  },
  {
    href: "/projects",
    label: "Projects",
    icon: (
      <>
        <path d="M12 3l5.5 7.5h-3L19 17H5l4.5-6.5h-3z" />
        <path d="M12 17v4" />
      </>
    ),
  },
  {
    href: "/estimates",
    label: "Estimates",
    icon: (
      <>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v4h4" />
        <path d="M9 12h6" />
        <path d="M9 16h4" />
      </>
    ),
  },
  {
    href: "/invoices",
    label: "Invoices",
    icon: (
      <>
        <path d="M5 3v18l2.5-1.6L10 21l2-1.6 2 1.6 2.5-1.6L19 21V3z" />
        <path d="M9 8h6" />
        <path d="M9 12h6" />
      </>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: (
      <>
        <circle cx="15" cy="7" r="2" />
        <circle cx="9" cy="17" r="2" />
        <path d="M4 7h9" />
        <path d="M17 7h3" />
        <path d="M4 17h3" />
        <path d="M11 17h9" />
      </>
    ),
  },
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
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/40 px-3 md:hidden"
    >
      <Icon>
        <path d="M4 7h16" />
        <path d="M4 12h16" />
        <path d="M4 17h16" />
      </Icon>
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
          <div key={link.href} className="contents">
            {/* Settings sits apart from the everyday pages. */}
            {link.href === "/settings" && <span aria-hidden="true" className="mx-3 my-2 h-px bg-white/15" />}
            <Link
              href={link.href}
              // Also closes it when the page tapped is the one already showing.
              onClick={() => setOpen(false)}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3",
                current ? "bg-primary font-semibold text-white" : "text-[#d5dbea] hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon>{link.icon}</Icon>
              {link.label}
            </Link>
          </div>
        );
      })}
    </nav>
    </>
  );
}

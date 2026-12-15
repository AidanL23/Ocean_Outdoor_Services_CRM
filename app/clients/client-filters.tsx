"use client";

import { startTransition, useEffect, useOptimistic, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import { clientsHref, type ClientsView } from "@/lib/clients/search";

/** How long after the last key press the list is searched. */
const TYPING_PAUSE_MS = 300;

/**
 * The search box and the agreement dropdown. Both change the page's address, which the
 * server reads, so refresh and links keep them.
 */
export function ClientFilters({
  view,
  typeOptions,
}: {
  view: ClientsView;
  typeOptions: { value: string; label: string }[];
}) {
  const router = useRouter();
  const { q, status, type, sort } = view;
  const here = clientsHref(view);
  const [text, setText] = useState(q);
  const [shownType, setShownType] = useOptimistic(type ?? "");
  const [seenQ, setSeenQ] = useState(q);
  // The search last sent for. The address can lag behind it, or briefly show an earlier one.
  const [asked, setAsked] = useState(q);
  // A clicked link's address, until it loads.
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  // A link or Back is changing the search, so the box copies it from the address.
  const [follow, setFollow] = useState(false);

  if (q !== seenQ) {
    setSeenQ(q);
    if (follow) {
      setText(q);
      setAsked(q);
      setFollow(false);
    }
  }
  if (leavingTo === here) setLeavingTo(null);

  useEffect(() => {
    // Searching while a link is loading would cancel the click. If the link only changes the
    // filters or sort, the search is sent once that has loaded.
    if (text.trim() === asked || leavingTo || follow) return;
    const timer = setTimeout(() => {
      setAsked(text.trim());
      // replace, not push: Back leaves the list rather than undoing one letter at a time.
      // shownType, not type: one just picked may still be loading.
      router.replace(clientsHref({ q: text.trim(), status, type: shownType || null, sort }), { scroll: false });
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, asked, leavingTo, follow, status, shownType, sort, router]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      const newTab = e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;
      // Phone and email links open another app; this page stays.
      if (!link || newTab || link.origin !== window.location.origin) return;
      const href = link.pathname + link.search;
      setLeavingTo(href === here ? null : href);
      // The link drops a search still loading, so it has to be sent again.
      setAsked(q);
      setFollow(text.trim() === q);
    }
    function onBack() {
      setLeavingTo(null);
      setFollow(true);
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onBack);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onBack);
    };
  }, [here, q, text]);

  function changeText(value: string) {
    setText(value);
    setFollow(false);
  }

  function pickType(value: string) {
    setLeavingTo(null);
    setFollow(false);
    setAsked(text.trim());
    startTransition(() => {
      setShownType(value);
      router.push(clientsHref({ q: text.trim(), status, type: value || null, sort }), { scroll: false });
    });
  }

  return (
    <form
      role="search"
      aria-label="Clients"
      onSubmit={(e) => e.preventDefault()}
      className="mb-4 flex flex-wrap items-end gap-3"
    >
      <div className="min-w-0 flex-[1_1_300px]">
        <Label htmlFor="client_search">Search</Label>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="M20 20l-4.2-4.2" />
            </svg>
            <Input
              id="client_search"
              type="search"
              // The Clear button does this job on every browser.
              className="pl-10 [&::-webkit-search-cancel-button]:hidden"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Name, phone, email or street"
              value={text}
              onChange={(e) => changeText(e.target.value)}
            />
          </div>
          {text && (
            <Button type="button" variant="secondary" onClick={() => changeText("")}>
              Clear
            </Button>
          )}
        </div>
      </div>
      <div className="min-w-0 flex-[0_1_220px]">
        <Label htmlFor="client_type">Active agreement</Label>
        <Select id="client_type" value={shownType} onChange={(e) => pickType(e.target.value)}>
          <option value="">Any</option>
          {typeOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>
    </form>
  );
}

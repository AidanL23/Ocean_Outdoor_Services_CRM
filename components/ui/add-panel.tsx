"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CardHeader, cardActionClasses } from "@/components/ui/card";

const CloseContext = createContext<() => void>(() => {});

/** Closes the AddPanel around a form, e.g. after a successful save. Does nothing outside one. */
export function useCloseAddPanel() {
  return useContext(CloseContext);
}

/**
 * A card's title with "+ Add …" on the right. The add form stays closed until that is
 * clicked, then shows under the title (with Cancel) above the card's list (children).
 */
export function AddPanel({
  title,
  addLabel,
  canAdd = true,
  plain = false,
  form,
  children,
}: {
  title: React.ReactNode;
  /** In a section with no card around it (see CardHeader). */
  plain?: boolean;
  /** e.g. "Add property": shown as "+ Add property". */
  addLabel: string;
  /** False hides "+ Add …", e.g. on a void invoice. */
  canAdd?: boolean;
  form: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Opening the form puts the cursor in its first field; closing it (Cancel or a save)
  // puts it back on "+ Add …", so keyboard users keep their place.
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select")?.focus();
    else if (wasOpen.current) toggle.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      <CardHeader
        title={title}
        plain={plain}
        action={
          canAdd && (
            <button ref={toggle} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cardActionClasses}>
              + {addLabel}
            </button>
          )
        }
      />
      {open && canAdd && (
        <div ref={panel} className="mb-3 rounded-lg bg-slate-100 p-3">
          <CloseContext.Provider value={() => setOpen(false)}>{form}</CloseContext.Provider>
        </div>
      )}
      {children}
    </>
  );
}

/** The Cancel button inside an AddPanel's form. */
export function CancelAdd() {
  const close = useCloseAddPanel();
  return (
    <Button type="button" variant="ghost" onClick={close}>
      Cancel
    </Button>
  );
}

"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { DraftMaintenanceForm } from "./draft-maintenance-form";

/**
 * The Invoices page's title and buttons. Drafting the month's maintenance invoices is used
 * once a month, so it opens from "Monthly maintenance" rather than sitting above the list.
 */
export function InvoicesHeader({ defaultMonth, maxMonth }: { defaultMonth: string; maxMonth: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader
        title="Invoices"
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              aria-expanded={open}
              aria-controls="monthly-maintenance"
              onClick={() => setOpen(!open)}
            >
              Monthly maintenance
            </Button>
            <LinkButton href="/invoices/new">New invoice</LinkButton>
          </>
        }
      />
      {open && (
        <Card id="monthly-maintenance" className="mb-4">
          <CardTitle>Monthly maintenance invoices</CardTitle>
          <p className="mb-3 max-w-[68ch] text-slate-600">
            Makes a draft for each client with something unbilled that month: monthly charges, per-visit visits marked
            done and extras. A draft gets its number when you finalise it.
          </p>
          <DraftMaintenanceForm defaultMonth={defaultMonth} maxMonth={maxMonth} />
        </Card>
      )}
    </>
  );
}

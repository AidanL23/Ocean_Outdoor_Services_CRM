"use client";

import { useState } from "react";
import { Button, type ButtonSize } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * A button that asks before it acts: the first click shows the question with
 * Confirm and Cancel; only Confirm submits `action`.
 */
export function ConfirmButton({
  action,
  label,
  question,
  confirmLabel,
  size = "md",
}: {
  action: (formData: FormData) => void | Promise<void>;
  label: string;
  question: string;
  confirmLabel: string;
  /** "sm" inside a row (Remove, Delete note). */
  size?: ButtonSize;
}) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button type="button" variant="quiet" size={size} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }

  return (
    <form
      action={action}
      role="alertdialog"
      aria-label={question}
      className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2"
    >
      <span className="text-sm font-semibold text-red-900">{question}</span>
      <SubmitButton variant="danger" size={size}>{confirmLabel}</SubmitButton>
      <Button type="button" variant="ghost" size={size} onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </form>
  );
}

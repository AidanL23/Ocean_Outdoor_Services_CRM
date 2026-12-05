/** A page's row of buttons, on a white card under its title. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-4 py-3">
      {children}
    </div>
  );
}

/** Pushes what follows to the right end of a Toolbar. */
export function ToolbarSpacer() {
  return <span className="flex-1" aria-hidden="true" />;
}

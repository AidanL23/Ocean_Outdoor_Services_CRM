// React resets a form after its action runs, even when the action returns an error.
// keepOnError() adds what was submitted to a failed result, so the fields can show it
// again (as their defaultValue) instead of losing what was typed.

export type Kept<S> = S & { values?: Record<string, string> };

export async function keepOnError<S extends { error: string | null }>(
  result: Promise<S>,
  formData: FormData
): Promise<Kept<S>> {
  const r = await result;
  if (!r.error) return r;
  return { ...r, values: Object.fromEntries([...formData].map(([k, v]) => [k, String(v)])) };
}

import { randomUUID } from "node:crypto";
import { afterEach } from "vitest";
import { supabase } from "@/lib/supabase/server";

/** Thrown by the mocked redirect() (see setup.ts). */
export class TestRedirect extends Error {
  constructor(public readonly url: string) {
    super(`redirect(${url})`);
  }
}

/** Awaits an action that should redirect, and returns where it redirected to. */
export async function expectRedirect(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (e) {
    if (e instanceof TestRedirect) return e.url;
    throw e;
  }
  throw new Error("Expected the action to redirect, but it returned normally");
}

/**
 * Gives a test file its own `TEST-<random>-` name prefix and deletes every client
 * created with it (and everything under them) after each test.
 * Call once at the top of a test file.
 */
export function setupTestData() {
  const prefix = `TEST-${randomUUID().slice(0, 8)}-`;
  afterEach(() => deleteTestClients(prefix));
  return { name: (label: string) => prefix + label };
}

function check<T>(result: { error: { message: string } | null; data?: T }, step: string) {
  if (result.error) throw new Error(`Test cleanup failed (${step}): ${result.error.message}`);
  return result.data as T;
}

/**
 * Deletes test clients whose name starts with `prefix` (optionally only those created
 * before `createdBefore`), with their invoices, notes, agreements, jobs and properties.
 * Children go first: these foreign keys don't cascade (only invoice_line_items and the
 * agreement child tables do).
 */
export async function deleteTestClients(prefix: string, createdBefore?: Date) {
  if (!prefix.startsWith("TEST-")) throw new Error("Only TEST- rows may be swept");

  let query = supabase.from("clients").select("id").like("name", `${prefix}%`);
  if (createdBefore) query = query.lt("created_at", createdBefore.toISOString());
  const clients = check(await query, "find clients") ?? [];
  if (clients.length === 0) return;
  const clientIds = clients.map((c) => c.id);

  const jobs = check(
    await supabase.from("jobs").select("id").in("client_id", clientIds),
    "find jobs"
  ) ?? [];
  const jobIds = jobs.map((j) => j.id);

  check(await supabase.from("invoices").delete().in("client_id", clientIds), "invoices");
  check(await supabase.from("activity_logs").delete().in("client_id", clientIds), "notes");
  if (jobIds.length > 0) {
    check(await supabase.from("invoices").delete().in("job_id", jobIds), "job invoices");
    check(await supabase.from("activity_logs").delete().in("job_id", jobIds), "job notes");
  }
  check(await supabase.from("service_agreements").delete().in("client_id", clientIds), "agreements");
  check(await supabase.from("jobs").delete().in("client_id", clientIds), "jobs");
  check(await supabase.from("properties").delete().in("client_id", clientIds), "properties");
  check(await supabase.from("clients").delete().in("id", clientIds), "clients");
}

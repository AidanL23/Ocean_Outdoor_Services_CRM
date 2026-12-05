// Exports every table to JSON and downloads every stored file (saved PDFs, logo),
// outside the repo (client data must not be committed).
// Usage: npm run backup            -> ~/robbie_CRM_backups/<timestamp>/
//        npm run backup -- <dir>   -> <dir>/<timestamp>/
// Output: <table>.json per table, and files/<bucket>/<path> per stored file.
// A folder ending in .partial is a run that failed: not a backup.
import { createClient } from "@supabase/supabase-js";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

// Every table, with the columns that order its rows. Add a table here when a
// migration creates one (backup-data.test.ts checks schema.sql and the migrations).
const TABLES = {
  clients: ["id"],
  properties: ["id"],
  jobs: ["id"],
  invoices: ["id"],
  invoice_line_items: ["id"],
  activity_logs: ["id"],
  app_settings: ["id"],
  service_types: ["id"],
  service_tasks: ["id"],
  service_agreements: ["id"],
  agreement_schedule_parts: ["id"],
  agreement_tasks: ["agreement_id", "task_id"],
  agreement_visits: ["id"],
  extra_services: ["id"],
  agreement_extras: ["id"],
  payments: ["id"],
  agreement_contracts: ["id"],
  document_pdfs: ["id"],
};
// The private Storage buckets: saved PDFs (migration 008) and the logo (migration 006).
const BUCKETS = ["documents", "branding"];
const PAGE_SIZE = 1000;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

// Both loops below stop only on an empty page, never on a short one: the server may
// cap a page below PAGE_SIZE, and stopping early would drop rows without an error.
async function fetchAll(table, orderBy) {
  const rows = [];
  for (;;) {
    let query = supabase.from(table).select("*");
    for (const column of orderBy) query = query.order(column);
    const { data, error } = await query.range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (data.length === 0) return rows;
    rows.push(...data);
  }
}

/** Every file path in a bucket. Storage lists one folder level at a time; a folder has no id. */
async function listFiles(bucket, prefix = "") {
  const paths = [];
  for (let offset = 0; ; ) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(prefix, { limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    if (data.length === 0) return paths;
    offset += data.length;
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) paths.push(...(await listFiles(bucket, path)));
      else paths.push(path);
    }
  }
}

const baseDir = process.argv[2] ?? join(homedir(), "robbie_CRM_backups");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const finalDir = join(baseDir, stamp);
// Written as <stamp>.partial and renamed at the end, so a run that fails partway
// can't be mistaken for a complete backup.
const outDir = `${finalDir}.partial`;
await mkdir(outDir, { recursive: true });

for (const [table, orderBy] of Object.entries(TABLES)) {
  const rows = await fetchAll(table, orderBy);
  await writeFile(join(outDir, `${table}.json`), JSON.stringify(rows, null, 2));
  console.log(`${table}: ${rows.length} rows`);
}

for (const bucket of BUCKETS) {
  const paths = await listFiles(bucket);
  for (const path of paths) {
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error) throw new Error(`${bucket}/${path}: ${error.message}`);
    const file = join(outDir, "files", bucket, ...path.split("/"));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await data.arrayBuffer()));
  }
  console.log(`${bucket}: ${paths.length} files`);
}
await rename(outDir, finalDir);
console.log(`Saved to ${finalDir}`);

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The backup lists its tables by hand; this catches a table created in the schema
// or in a migration but missing from the backup.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const createdTables = (sql: string) =>
  [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map((m) => m[1]);

describe("backup-data", () => {
  it("backs up every table created in supabase/schema.sql and the migrations", () => {
    const migrations = readdirSync(new URL("../supabase/migrations/", import.meta.url))
      .filter((name) => name.endsWith(".sql"))
      .map((name) => read(`../supabase/migrations/${name}`));
    const tables = new Set([read("../supabase/schema.sql"), ...migrations].flatMap(createdTables));

    const tablesBlock = read("./backup-data.mjs").match(/const TABLES = \{([\s\S]*?)\};/)![1];
    const backupTables = [...tablesBlock.matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);

    expect(tables.size).toBeGreaterThan(0);
    expect(backupTables.sort()).toEqual([...tables].sort());
  });
});

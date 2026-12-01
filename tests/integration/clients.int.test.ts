import { describe, expect, it } from "vitest";
import { createClient, updateClient } from "@/app/clients/actions";
import { supabase } from "@/lib/supabase/server";
import { deleteTestClients, expectRedirect, setupTestData } from "./helpers";

const t = setupTestData();

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

async function getClient(id: string) {
  const { data, error } = await supabase.from("clients").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return data;
}

describe("clients (integration)", () => {
  it("createClient saves a Lead and redirects to its page", async () => {
    const url = await expectRedirect(createClient(form({ name: t.name("Create") })));

    const id = url.match(/^\/clients\/([0-9a-f-]{36})$/)?.[1];
    expect(id).toBeDefined();
    const client = await getClient(id!);
    expect(client.name).toBe(t.name("Create"));
    expect(client.status).toBe("lead");
  });

  it("updateClient changes the status", async () => {
    const id = (await expectRedirect(createClient(form({ name: t.name("Update") })))).split("/")[2];

    await expectRedirect(updateClient(id, form({ name: t.name("Update"), status: "active" })));

    expect((await getClient(id)).status).toBe("active");
  });

  it("the database rejects a status outside the allowed list", async () => {
    const { error } = await supabase
      .from("clients")
      .insert({ name: t.name("Bad status"), status: "prospect" });
    expect(error?.message).toMatch(/clients_status_check/);
  });

  it("cleanup removes the client and what hangs off it", async () => {
    const id = (await expectRedirect(createClient(form({ name: t.name("Cleanup") })))).split("/")[2];
    const { error } = await supabase
      .from("properties")
      .insert({ client_id: id, address: "1 Test St" });
    if (error) throw new Error(error.message);

    await deleteTestClients(t.name("Cleanup"));

    const left = await supabase.from("clients").select("id").eq("id", id);
    expect(left.data).toEqual([]);
  });
});

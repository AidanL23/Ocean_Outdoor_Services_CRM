import "server-only";
import { supabase } from "@/lib/supabase/server";
import { matchClient } from "./search";

/**
 * Clients matching a search (all of them when it's blank), by name. `matchedAddress` is set
 * when only a property's address matched. The list is small, so it's searched in memory.
 */
export async function searchClients(search: string) {
  const { data, error } = await supabase
    .from("clients")
    .select("id, name, phone, email, status, properties(address)")
    .order("name");
  if (error) throw new Error(error.message);
  return data.flatMap(({ properties, ...client }) => {
    const { matches, address } = matchClient({ ...client, addresses: properties.map((p) => p.address) }, search);
    return matches ? [{ ...client, matchedAddress: address }] : [];
  });
}

"use server";

// Maintenance contracts (Phase 6b): creating one from an agreement, editing its wording,
// its status (accepting it activates a draft agreement), saving its PDF as sent, deleting it.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { getContractWording } from "@/lib/settings";
import { parseContractWordingForm } from "@/lib/contracts/input";
import { contractStatusChangeError, DRAFT_CONTRACT_STATUS } from "@/lib/contracts/status";
import { loadContract } from "@/lib/contracts/load";
import { htmlToPdf } from "@/lib/documents/pdf";
import { DOCUMENTS_BUCKET } from "@/lib/documents/storage";

export type ContractFormState = { error: string | null; saved?: boolean };

const SAVED: ContractFormState = { error: null, saved: true };
const failed = (error: string): ContractFormState => ({ error });

type ContractRef = { id: string; status: string; agreement_id: string; client_id: string };

async function findContract(id: string): Promise<ContractRef | { error: string }> {
  const { data, error } = await supabase
    .from("agreement_contracts")
    .select("id, status, agreement_id, service_agreements(client_id)")
    .eq("id", id)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data || !data.service_agreements) return { error: "This contract no longer exists." };
  return { id: data.id, status: data.status, agreement_id: data.agreement_id, client_id: data.service_agreements.client_id };
}

function revalidateContract(c: Pick<ContractRef, "id" | "agreement_id" | "client_id">) {
  revalidatePath("/");
  // Accepting a contract can activate its agreement, which shows on the clients list.
  revalidatePath("/clients");
  revalidatePath(`/contracts/${c.id}`);
  revalidatePath(`/agreements/${c.agreement_id}`);
  revalidatePath(`/clients/${c.client_id}`);
}

/**
 * A new draft contract for an agreement, numbered V1, V2, … per agreement, with the standard
 * wording from settings. Opens it for editing.
 */
export async function createContract(agreementId: string) {
  const [{ data: agreement, error }, wording] = await Promise.all([
    supabase.from("service_agreements").select("id, client_id").eq("id", agreementId).maybeSingle(),
    getContractWording(),
  ]);
  if (error) throw new Error(error.message);
  if (!agreement) throw new Error("This agreement no longer exists.");

  // The next version number. If another contract takes it first (two clicks at once), the
  // unique key refuses this one: try again with the number after it.
  let data: { id: string } | null = null;
  for (let attempt = 0; !data; attempt++) {
    const { data: last, error: lastError } = await supabase
      .from("agreement_contracts")
      .select("version")
      .eq("agreement_id", agreementId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastError) throw new Error(lastError.message);

    const inserted = await supabase
      .from("agreement_contracts")
      .insert({ agreement_id: agreementId, version: (last?.version ?? 0) + 1, status: DRAFT_CONTRACT_STATUS, ...wording })
      .select("id")
      .single();
    if (inserted.error && !(inserted.error.code === "23505" && attempt < 2)) throw new Error(inserted.error.message);
    data = inserted.data;
  }

  revalidateContract({ id: data.id, agreement_id: agreementId, client_id: agreement.client_id });
  redirect(`/contracts/${data.id}/edit`);
}

/** Saves a contract's wording, then opens it. */
export async function updateContract(id: string, _prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  const contract = await findContract(id);
  if ("error" in contract) return failed(contract.error);
  const parsed = parseContractWordingForm(formData);
  if (!parsed.ok) return failed(parsed.error);

  const { error } = await supabase.from("agreement_contracts").update(parsed.value).eq("id", id);
  if (error) return failed(error.message);

  revalidateContract(contract);
  redirect(`/contracts/${id}`);
}

/** Draft, sent, accepted or declined: any change. Accepting it activates a draft agreement. */
export async function changeContractStatus(
  id: string,
  _prev: ContractFormState,
  formData: FormData
): Promise<ContractFormState> {
  const contract = await findContract(id);
  if ("error" in contract) return failed(contract.error);
  const next = formData.get("status");
  const problem = contractStatusChangeError(contract.status, next);
  if (problem) return failed(problem);

  const { data, error } = await supabase
    .from("agreement_contracts")
    .update({ status: String(next) })
    .eq("id", id)
    .eq("status", contract.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This contract was just changed. Reload the page.");

  if (next === "accepted") {
    // Only a draft agreement; an active or ended one keeps its status.
    const { error: activateError } = await supabase
      .from("service_agreements")
      .update({ status: "active" })
      .eq("id", contract.agreement_id)
      .eq("status", "draft");
    if (activateError) {
      revalidateContract(contract);
      return failed(`The contract is accepted, but the agreement couldn't be activated: ${activateError.message}`);
    }
  }

  revalidateContract(contract);
  return SAVED;
}

/**
 * Saves the contract's PDF as it is now, as the copy that was sent: stored in the private
 * "documents" bucket and listed on the contract, agreement and client pages. A draft becomes sent.
 */
export async function saveContractCopy(id: string): Promise<ContractFormState> {
  const contract = await findContract(id);
  if ("error" in contract) return failed(contract.error);
  const loaded = await loadContract(id);
  if (!loaded) return failed("This contract no longer exists.");

  let pdf: Buffer;
  try {
    pdf = await htmlToPdf(loaded.html, { footer: loaded.footer });
  } catch (e) {
    return failed(`The PDF couldn't be made: ${e instanceof Error ? e.message : String(e)}`);
  }

  const path = `contracts/${id}/${crypto.randomUUID()}.pdf`;
  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(path, pdf, { contentType: "application/pdf" });
  if (uploadError) return failed(uploadError.message);

  const { error } = await supabase
    .from("document_pdfs")
    .insert({ contract_id: id, file_name: loaded.fileName, storage_path: path });
  if (error) {
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
    return failed(error.message);
  }

  if (contract.status === DRAFT_CONTRACT_STATUS) {
    const { error: statusError } = await supabase
      .from("agreement_contracts")
      .update({ status: "sent" })
      .eq("id", id)
      .eq("status", DRAFT_CONTRACT_STATUS);
    if (statusError) {
      revalidateContract(contract);
      return failed(`The PDF was saved, but the contract couldn't be marked sent: ${statusError.message}`);
    }
  }

  revalidateContract(contract);
  return SAVED;
}

/** Deletes a contract with its saved PDFs, then opens its agreement. Not an accepted one. */
export async function deleteContract(id: string) {
  const contract = await findContract(id);
  if ("error" in contract) throw new Error(contract.error);
  if (contract.status === "accepted") throw new Error("An accepted contract can't be deleted.");

  const { data: files, error: filesError } = await supabase
    .from("document_pdfs")
    .select("storage_path")
    .eq("contract_id", id);
  if (filesError) throw new Error(filesError.message);

  const { data: deleted, error } = await supabase
    .from("agreement_contracts")
    .delete()
    .eq("id", id)
    .neq("status", "accepted")
    .select("id");
  if (error) throw new Error(error.message);
  // Accepted since the check above: it stays, and so do its files.
  if (deleted.length === 0) throw new Error("This contract was just accepted, so it can't be deleted. Reload the page.");

  // Best effort: a leftover file is harmless (nothing links to it any more).
  if (files.length > 0) await supabase.storage.from(DOCUMENTS_BUCKET).remove(files.map((f) => f.storage_path));

  revalidateContract(contract);
  redirect(`/agreements/${contract.agreement_id}`);
}

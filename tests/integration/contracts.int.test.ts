// Phase 6b: maintenance contracts made from agreements (docs/test-plan.md section 6).
// Needs migration 009.
import { describe, expect, it } from "vitest";
import {
  changeContractStatus,
  createContract,
  deleteContract,
  saveContractCopy,
  updateContract,
} from "@/app/contracts/actions";
import { GET as getContractHtml } from "@/app/api/contracts/[id]/html/route";
import { deleteAgreement } from "@/app/agreements/actions";
import { deleteClient } from "@/app/clients/actions";
import { DOCUMENTS_BUCKET } from "@/lib/documents/storage";
import { clientUsage } from "@/lib/clients/usage";
import { CONTRACT_WORDING_FIELDS } from "@/lib/contracts/wording";
import { supabase } from "@/lib/supabase/server";
import { expectRedirect, setupTestData } from "./helpers";
import { findRow, form, makeAgreement, makeClient, makeProperty } from "./fixtures";

const t = setupTestData();
const noPrev = { error: null };

/** A new contract for the agreement, through the app; returns its id. */
async function newContract(agreementId: string) {
  const url = await expectRedirect(createContract(agreementId));
  const match = url.match(/^\/contracts\/([0-9a-f-]+)\/edit$/);
  if (!match) throw new Error(`Unexpected redirect ${url}`);
  return match[1];
}

async function contractFiles(contractId: string) {
  const { data, error } = await supabase
    .from("document_pdfs")
    .select("id, file_name, storage_path")
    .eq("contract_id", contractId);
  if (error) throw new Error(error.message);
  return data;
}

/** The wording form as the edit page submits it, with `changes` on top of the contract's own. */
async function wordingForm(contractId: string, changes: Record<string, string>) {
  const row = (await findRow("agreement_contracts", contractId))!;
  return form({
    ...Object.fromEntries(CONTRACT_WORDING_FIELDS.map(({ name }) => [name, String(row[name])])),
    ...changes,
  });
}

describe("contracts", () => {
  it("are drafts numbered V1, V2, … per agreement, with the settings' wording", async () => {
    const clientId = await makeClient(t.name("Contract"));
    const { agreementId } = await makeAgreement(clientId);
    const { data: settings } = await supabase.from("app_settings").select("*").single();

    const first = await newContract(agreementId);
    const second = await newContract(agreementId);

    expect(await findRow("agreement_contracts", first)).toMatchObject({
      agreement_id: agreementId,
      version: 1,
      status: "draft",
      overview_text: settings!.contract_overview_text,
      pet_waste_text: settings!.contract_pet_waste_text,
      footer_text: settings!.contract_footer_text,
    });
    expect(await findRow("agreement_contracts", second)).toMatchObject({ version: 2 });
  });

  it("get different versions when two are made at once", async () => {
    const clientId = await makeClient(t.name("Contract race"));
    const { agreementId } = await makeAgreement(clientId);
    const ids = await Promise.all([newContract(agreementId), newContract(agreementId), newContract(agreementId)]);
    const versions = await Promise.all(ids.map(async (id) => (await findRow("agreement_contracts", id))!.version));
    expect([...versions].sort()).toEqual([1, 2, 3]);
  });

  it("keep their own wording, and refuse an unknown placeholder", async () => {
    const clientId = await makeClient(t.name("Contract wording"));
    const { agreementId } = await makeAgreement(clientId);
    const contractId = await newContract(agreementId);

    const url = await expectRedirect(
      updateContract(contractId, noPrev, await wordingForm(contractId, { objective_text: "Keep {property} tidy." }))
    );
    expect(url).toBe(`/contracts/${contractId}`);
    expect(await findRow("agreement_contracts", contractId)).toMatchObject({ objective_text: "Keep {property} tidy." });

    const refused = await updateContract(
      contractId,
      noPrev,
      await wordingForm(contractId, { pet_waste_text: "Fee {deposit}" })
    );
    expect(refused.error).toMatch(/unknown placeholder: \{deposit\}/);
  });

  it("render with the agreement's address and prices", async () => {
    const clientId = await makeClient(t.name("Contract render"));
    const propertyId = await makeProperty(clientId, "702 Orange St, Testville");
    const { agreementId } = await makeAgreement(clientId, { property_id: propertyId });
    const contractId = await newContract(agreementId);

    const response = await getContractHtml(new Request(`http://localhost/api/contracts/${contractId}/html`), {
      params: Promise.resolve({ id: contractId }),
    });
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Proposal for 702 Orange St");
    expect(html).toContain("$40");
  });
});

describe("contract status", () => {
  it("accepting activates a draft agreement; an active one stays as it is", async () => {
    const clientId = await makeClient(t.name("Contract accept"));
    const { agreementId } = await makeAgreement(clientId, { status: "draft" });
    const contractId = await newContract(agreementId);

    expect(await changeContractStatus(contractId, noPrev, form({ status: "accepted" }))).toEqual({
      error: null,
      saved: true,
    });
    expect(await findRow("agreement_contracts", contractId)).toMatchObject({ status: "accepted" });
    expect(await findRow("service_agreements", agreementId)).toMatchObject({ status: "active" });

    const ended = (await makeAgreement(clientId, { status: "ended" })).agreementId;
    const endedContract = await newContract(ended);
    await changeContractStatus(endedContract, noPrev, form({ status: "accepted" }));
    expect(await findRow("service_agreements", ended)).toMatchObject({ status: "ended" });
  });

  it("refuses an unknown status or the same one", async () => {
    const clientId = await makeClient(t.name("Contract status"));
    const contractId = await newContract((await makeAgreement(clientId)).agreementId);
    expect((await changeContractStatus(contractId, noPrev, form({ status: "paid" }))).error).toBe("Unknown status.");
    expect((await changeContractStatus(contractId, noPrev, form({ status: "draft" }))).error).toMatch(/already draft/);
  });
});

describe("contract sent copies", () => {
  // Makes a real PDF with the installed Edge or Chrome (lib/documents/pdf.ts).
  it(
    "stores the PDF, marks a draft contract sent, and removes it with the agreement",
    async () => {
      const clientId = await makeClient(t.name("Contract copy"));
      const propertyId = await makeProperty(clientId, "702 Orange St");
      const { agreementId } = await makeAgreement(clientId, { property_id: propertyId });
      const contractId = await newContract(agreementId);

      expect(await saveContractCopy(contractId)).toEqual({ error: null, saved: true });
      expect(await findRow("agreement_contracts", contractId)).toMatchObject({ status: "sent" });

      const files = await contractFiles(contractId);
      expect(files).toHaveLength(1);
      expect(files[0].file_name).toBe("Maintenance Contract for 702 Orange St 2026 V1.pdf");
      const stored = await supabase.storage.from(DOCUMENTS_BUCKET).download(files[0].storage_path);
      if (stored.error) throw new Error(stored.error.message);
      expect(Buffer.from(await stored.data.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");

      // Deleting the agreement deletes its contracts and their stored files.
      await expectRedirect(deleteAgreement(agreementId));
      expect(await findRow("agreement_contracts", contractId)).toBeNull();
      const gone = await supabase.storage.from(DOCUMENTS_BUCKET).download(files[0].storage_path);
      expect(gone.error).not.toBeNull();
    },
    60_000
  );

  it(
    "are removed with the client",
    async () => {
      const clientId = await makeClient(t.name("Contract copy client"));
      const contractId = await newContract((await makeAgreement(clientId)).agreementId);
      await saveContractCopy(contractId);
      const files = await contractFiles(contractId);
      expect(files).toHaveLength(1);

      await expectRedirect(deleteClient(clientId));
      const gone = await supabase.storage.from(DOCUMENTS_BUCKET).download(files[0].storage_path);
      expect(gone.error).not.toBeNull();
    },
    60_000
  );
});

describe("deleting contracts", () => {
  it("deletes a contract with its saved PDFs, then opens the agreement", async () => {
    const clientId = await makeClient(t.name("Delete contract"));
    const { agreementId } = await makeAgreement(clientId);
    const contractId = await newContract(agreementId);
    await supabase
      .from("document_pdfs")
      .insert({ contract_id: contractId, file_name: "x.pdf", storage_path: `contracts/${contractId}/missing.pdf` });

    expect(await expectRedirect(deleteContract(contractId))).toBe(`/agreements/${agreementId}`);
    expect(await findRow("agreement_contracts", contractId)).toBeNull();
    expect(await contractFiles(contractId)).toHaveLength(0);
  });

  it("an agreement with an accepted contract can't be deleted; the client's delete counts its contracts", async () => {
    const clientId = await makeClient(t.name("Delete agreement accepted"));
    const { agreementId } = await makeAgreement(clientId, { status: "draft" });
    const contractId = await newContract(agreementId);
    await newContract(agreementId);
    expect((await clientUsage(clientId)).contracts).toBe(2);

    await changeContractStatus(contractId, noPrev, form({ status: "accepted" }));
    await expect(deleteAgreement(agreementId)).rejects.toThrow(/accepted contract/);
    expect(await findRow("service_agreements", agreementId)).not.toBeNull();
    expect(await findRow("agreement_contracts", contractId)).not.toBeNull();
  });

  it("refuses an accepted contract", async () => {
    const clientId = await makeClient(t.name("Delete accepted contract"));
    const contractId = await newContract((await makeAgreement(clientId)).agreementId);
    await changeContractStatus(contractId, noPrev, form({ status: "accepted" }));
    await expect(deleteContract(contractId)).rejects.toThrow(/accepted contract can't be deleted/);
    expect(await findRow("agreement_contracts", contractId)).not.toBeNull();
  });

  it("a saved PDF belongs to exactly one estimate, invoice or contract", async () => {
    const { error } = await supabase
      .from("document_pdfs")
      .insert({ file_name: "orphan.pdf", storage_path: "nowhere/orphan.pdf" });
    expect(error?.message).toMatch(/document_pdfs_owner_check/);
  });
});

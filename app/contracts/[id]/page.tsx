import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SentDocuments } from "@/components/sent-documents";
import { loadContract } from "@/lib/contracts/load";
import { DRAFT_CONTRACT_STATUS } from "@/lib/contracts/status";
import { deleteContract } from "../actions";
import { ContractStatusControls, SaveContractCopyButton } from "../contract-controls";

export const dynamic = "force-dynamic";

/** A contract: the document and what happens to it. Its wording is changed on the edit page. */
export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contract = await loadContract(id);
  if (!contract) notFound();

  const { data: pdfs, error } = await supabase
    .from("document_pdfs")
    .select("id, file_name, created_at")
    .eq("contract_id", id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  const { model } = contract;
  const title = `Contract V${contract.version}`;

  return (
    <div>
      <Link href={`/agreements/${contract.agreementId}`} className="text-sm text-gray-500 hover:underline">
        ← {contract.serviceType} agreement · {contract.clientName}
      </Link>
      <div className="mb-6 mt-1 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            {title}
            <span className="font-normal text-gray-600"> · {model.title}</span>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <StatusBadge status={contract.status} />
            <span>{model.term}</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-start justify-end gap-2">
            <LinkButton href={`/contracts/${id}/edit`} variant="secondary">
              Edit
            </LinkButton>
            {/* A plain link: a Next.js <Link> to a download leaves the router on the PDF's
                address, and the page's server actions then post there and never finish. */}
            <a
              href={`/api/contracts/${id}/pdf?download=1`}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-900 transition-colors hover:bg-gray-50"
            >
              Download PDF
            </a>
            <SaveContractCopyButton contractId={id} isDraft={contract.status === DRAFT_CONTRACT_STATUS} />
          </div>
          <ContractStatusControls contractId={id} status={contract.status} />
        </div>
      </div>

      <p className="mb-6 text-sm text-gray-500">
        The prices, visits, schedule and calendar come from the agreement as it is now. Accepting the contract
        activates a draft agreement.
      </p>

      <Card className="mb-6">
        <CardTitle>Saved PDFs (as sent)</CardTitle>
        <SentDocuments
          files={pdfs}
          empty={'None yet. "Save sent copy" stores the PDF as it is now and marks a draft contract sent.'}
        />
      </Card>

      <Card className="mb-6">
        <CardTitle>Preview</CardTitle>
        <iframe
          src={`/api/contracts/${id}/html`}
          title={`${title} preview`}
          className="h-[1100px] w-full rounded border border-gray-200"
        />
      </Card>

      <Card>
        <CardTitle>Delete contract</CardTitle>
        {contract.status === "accepted" ? (
          <p className="text-sm text-gray-600">An accepted contract can&apos;t be deleted.</p>
        ) : (
          <ConfirmButton
            action={deleteContract.bind(null, id)}
            label="Delete contract"
            question={`Delete ${title} with its saved PDFs? This can't be undone.`}
            confirmLabel="Delete contract"
          />
        )}
      </Card>
    </div>
  );
}

import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { Toolbar, ToolbarSpacer } from "@/components/ui/toolbar";
import { LinkButton, buttonClasses } from "@/components/ui/button";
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
      <PageHeader
        back={
          <BackLink href={`/agreements/${contract.agreementId}`}>
            {contract.serviceType} agreement · {contract.clientName}
          </BackLink>
        }
        title={
          <>
            {title}
            <span className="font-medium text-slate-600"> · {model.title}</span>
          </>
        }
        meta={
          <>
            <StatusBadge status={contract.status} />
            <span>{model.term}</span>
          </>
        }
      />
      <Toolbar>
        <LinkButton href={`/contracts/${id}/edit`} variant="secondary">
          Edit
        </LinkButton>
        {/* A plain link: a Next.js <Link> to a download leaves the router on the PDF's
            address, and the page's server actions then post there and never finish. */}
        <a
          href={`/api/contracts/${id}/pdf?download=1`}
          className={buttonClasses("secondary")}
        >
          Download PDF
        </a>
        <SaveContractCopyButton contractId={id} isDraft={contract.status === DRAFT_CONTRACT_STATUS} />
        <ToolbarSpacer />
        <ContractStatusControls contractId={id} status={contract.status} />
      </Toolbar>

      <p className="mb-4 text-slate-600">
        The prices, visits, schedule and calendar come from the agreement as it is now. Accepting the contract
        activates a draft agreement.
      </p>

      <Card className="mb-4">
        <CardTitle>Saved PDFs (as sent)</CardTitle>
        <SentDocuments
          files={pdfs}
          empty={'None yet. "Save sent copy" stores the PDF as it is now and marks a draft contract sent.'}
        />
      </Card>

      <Card className="mb-4">
        <CardTitle>Preview</CardTitle>
        <iframe
          src={`/api/contracts/${id}/html`}
          title={`${title} preview`}
          className="h-[1100px] w-full rounded-lg border border-slate-200"
        />
      </Card>

      <Card>
        <CardTitle>Delete contract</CardTitle>
        {contract.status === "accepted" ? (
          <p className="text-slate-600">An accepted contract can&apos;t be deleted.</p>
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

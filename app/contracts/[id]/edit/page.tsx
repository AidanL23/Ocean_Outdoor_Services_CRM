import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { CONTRACT_WORDING_FIELDS, type ContractWording } from "@/lib/contracts/wording";
import { ContractWordingEditForm } from "../../contract-controls";

export const dynamic = "force-dynamic";

/** A contract's edit page: its own copy of the standard wording. */
export default async function EditContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: contract, error } = await supabase
    .from("agreement_contracts")
    .select("*, service_agreements(clients(name), service_types(name))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!contract) notFound();

  const wording = Object.fromEntries(
    CONTRACT_WORDING_FIELDS.map(({ name }) => [name, contract[name]])
  ) as ContractWording;
  const a = contract.service_agreements;

  return (
    <div className="max-w-2xl">
      <PageHeader
        back={<BackLink href={`/contracts/${id}`}>Contract V{contract.version}</BackLink>}
        title={`Edit contract V${contract.version}`}
        meta={`${a?.service_types?.name} agreement · ${a?.clients?.name}`}
      />
      <Card>
        <ContractWordingEditForm contractId={id} wording={wording} cancelHref={`/contracts/${id}`} />
      </Card>
    </div>
  );
}

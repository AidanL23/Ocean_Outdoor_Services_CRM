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
      <h1 className="mb-1 text-xl font-semibold text-gray-900">Edit contract V{contract.version}</h1>
      <p className="mb-6 text-sm text-gray-500">
        {a?.service_types?.name} agreement · {a?.clients?.name}
      </p>
      <Card>
        <ContractWordingEditForm contractId={id} wording={wording} cancelHref={`/contracts/${id}`} />
      </Card>
    </div>
  );
}

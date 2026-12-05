import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { deleteClient, updateClient } from "@/app/clients/actions";
import { Card, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { clientUsage } from "@/lib/clients/usage";
import { listJoin, plural } from "@/lib/utils";
import { Input, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ClientStatusSelect } from "@/components/client-status-select";
import { DEFAULT_CLIENT_STATUS, isClientStatus } from "@/lib/clients/status";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { data: client } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .single();

  if (!client) notFound();

  const usage = await clientUsage(client.id);
  const removes = listJoin([
    usage.properties && plural(usage.properties, "property", "properties"),
    usage.jobs && plural(usage.jobs, "project"),
    usage.estimates && plural(usage.estimates, "estimate"),
    usage.notes && plural(usage.notes, "note"),
    usage.agreements && plural(usage.agreements, "agreement"),
    usage.contracts && `${plural(usage.contracts, "contract")} with their saved PDFs`,
  ]);

  return (
    <div className="max-w-lg">
      <PageHeader back={<BackLink href={`/clients/${client.id}`}>{client.name}</BackLink>} title="Edit client" />
      <Card>
        <form action={updateClient.bind(null, client.id)}>
          <FieldGroup>
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required defaultValue={client.name} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" type="tel" defaultValue={client.phone ?? ""} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" defaultValue={client.email ?? ""} />
          </FieldGroup>
          <ClientStatusSelect
            defaultValue={isClientStatus(client.status) ? client.status : DEFAULT_CLIENT_STATUS}
          />
          <Button type="submit">Save changes</Button>
        </form>
      </Card>

      <Card className="mt-4">
        <CardTitle>Delete client</CardTitle>
        {usage.invoices > 0 && usage.invoices === usage.drafts ? (
          <p className="text-sm text-slate-600">
            {client.name} has {plural(usage.drafts, "draft invoice")}. Delete {usage.drafts === 1 ? "it" : "them"} first,
            then this client can be deleted.
          </p>
        ) : usage.invoices > 0 ? (
          <p className="text-sm text-slate-600">
            {client.name} has {plural(usage.invoices, "invoice")}, so they can&apos;t be deleted.
            Set their status to Past client instead.
          </p>
        ) : usage.estimatePayments > 0 ? (
          <p className="text-sm text-slate-600">
            {client.name} has an estimate with a deposit recorded, so they can&apos;t be deleted.
            Set their status to Past client instead.
          </p>
        ) : (
          <ConfirmButton
            action={deleteClient.bind(null, client.id)}
            label="Delete client"
            question={`Delete ${client.name}${removes ? ` and their ${removes}` : ""}? This can't be undone.`}
            confirmLabel="Delete client"
          />
        )}
      </Card>
    </div>
  );
}

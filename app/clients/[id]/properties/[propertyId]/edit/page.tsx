import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { deleteProperty, updateProperty } from "@/app/clients/actions";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { propertyUsage } from "@/lib/clients/usage";
import { listJoin, plural } from "@/lib/utils";

export default async function EditPropertyPage({
  params,
}: {
  params: Promise<{ id: string; propertyId: string }>;
}) {
  const { id, propertyId } = await params;
  const { data: property } = await supabase
    .from("properties")
    .select("id, address, site_instructions, clients(name)")
    .eq("id", propertyId)
    .eq("client_id", id)
    .maybeSingle();

  if (!property) notFound();

  const usage = await propertyUsage(property.id);
  const usedBy = listJoin([
    usage.jobs && plural(usage.jobs, "project"),
    usage.agreements && plural(usage.agreements, "agreement"),
  ]);

  return (
    <div className="max-w-lg">
      <PageHeader back={<BackLink href={`/clients/${id}`}>{property.clients?.name ?? "Client"}</BackLink>} title="Edit property" />
      <Card>
        <form action={updateProperty.bind(null, property.id)}>
          <FieldGroup>
            <Label htmlFor="address">Address</Label>
            <Input id="address" name="address" required defaultValue={property.address} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="site_instructions">Site instructions</Label>
            <Textarea
              id="site_instructions"
              name="site_instructions"
              rows={3}
              defaultValue={property.site_instructions ?? ""}
            />
          </FieldGroup>
          <div className="flex gap-2">
            <Button type="submit">Save changes</Button>
            <LinkButton href={`/clients/${id}`} variant="ghost">
              Cancel
            </LinkButton>
          </div>
        </form>
      </Card>

      <Card className="mt-4">
        <CardTitle>Delete property</CardTitle>
        {usedBy ? (
          <p className="text-sm text-slate-600">
            {usedBy} {usage.jobs + usage.agreements === 1 ? "uses" : "use"} this property, so it
            can&apos;t be deleted. Move {usage.jobs + usage.agreements === 1 ? "it" : "them"} to
            another property first.
          </p>
        ) : (
          <ConfirmButton
            action={deleteProperty.bind(null, property.id)}
            label="Delete property"
            question={`Delete ${property.address}? This can't be undone.`}
            confirmLabel="Delete property"
          />
        )}
      </Card>
    </div>
  );
}

import { PageHeader, BackLink } from "@/components/ui/page-header";
import { createClient } from "@/app/clients/actions";
import { Card } from "@/components/ui/card";
import { Input, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ClientStatusSelect } from "@/components/client-status-select";
import { DEFAULT_CLIENT_STATUS } from "@/lib/clients/status";

export default function NewClientPage() {
  return (
    <div className="max-w-lg">
      <PageHeader back={<BackLink href="/clients">Clients</BackLink>} title="New client" />
      <Card>
        <form action={createClient}>
          <FieldGroup>
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" type="tel" />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" />
          </FieldGroup>
          <ClientStatusSelect defaultValue={DEFAULT_CLIENT_STATUS} />
          <Button type="submit">Create client</Button>
        </form>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import { createJob } from "@/app/projects/actions";
import { Input, Textarea, Select, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ARCHIVED_JOB_STATUS, DEFAULT_JOB_STATUS, JOB_STATUSES } from "@/lib/jobs/status";

/** A new project. The property list only shows the chosen client's properties. */
export function NewProjectForm({
  clients,
  properties,
  defaultClientId,
}: {
  clients: { id: string; name: string }[];
  properties: { id: string; address: string; client_id: string | null }[];
  defaultClientId: string;
}) {
  // A link can name a client that has since been deleted: then none is chosen.
  const [clientId, setClientId] = useState(clients.some((c) => c.id === defaultClientId) ? defaultClientId : "");
  const [propertyId, setPropertyId] = useState("");

  function chooseClient(id: string) {
    setClientId(id);
    // A property belongs to one client, so a client change clears it.
    setPropertyId("");
  }

  return (
    <form action={createJob}>
      <FieldGroup>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="client_id">Client</Label>
        <Select id="client_id" name="client_id" required value={clientId} onChange={(e) => chooseClient(e.target.value)}>
          <option value="" disabled>
            Select a client
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="property_id">Property</Label>
        <Select id="property_id" name="property_id" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
          <option value="">No property / not sure yet</option>
          {properties
            .filter((p) => p.client_id === clientId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.address}
              </option>
            ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="status">Status</Label>
        <Select id="status" name="status" defaultValue={DEFAULT_JOB_STATUS}>
          {JOB_STATUSES.filter((s) => s.value !== ARCHIVED_JOB_STATUS).map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="scope_of_work">Scope of Work</Label>
        <Textarea id="scope_of_work" name="scope_of_work" rows={3} />
      </FieldGroup>
      <Button type="submit">Create Project</Button>
    </form>
  );
}

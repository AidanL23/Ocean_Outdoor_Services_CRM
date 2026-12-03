import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { NewProjectForm } from "./new-project-form";

export default async function NewJobPage({
  searchParams,
}: {
  searchParams: Promise<{ client_id?: string }>;
}) {
  const { client_id: preselectedClientId } = await searchParams;

  const [{ data: clients }, { data: properties, error: propertiesError }] = await Promise.all([
    supabase.from("clients").select("id, name").order("name"),
    supabase.from("properties").select("id, address, client_id").order("address"),
  ]);
  if (propertiesError) throw new Error(propertiesError.message);

  return (
    <div className="max-w-lg">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">New Project</h1>
      <Card>
        <NewProjectForm
          clients={clients ?? []}
          properties={properties}
          defaultClientId={preselectedClientId ?? ""}
        />
      </Card>
    </div>
  );
}

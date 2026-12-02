import Link from "next/link";
import { supabase } from "@/lib/supabase/server";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/button";
import { ARCHIVED_JOB_STATUS } from "@/lib/jobs/status";
import { plural } from "@/lib/utils";
import { projectNumberLabel } from "@/lib/jobs/number";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { archived } = await searchParams;
  const showArchived = archived === "1";

  const { data: allJobs, error } = await supabase
    .from("jobs")
    .select("id, project_number, title, status, clients(name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  // Archived jobs are hidden unless asked for; they stay on the client page.
  const archivedCount = allJobs.filter((j) => j.status === ARCHIVED_JOB_STATUS).length;
  const jobs = showArchived ? allJobs : allJobs.filter((j) => j.status !== ARCHIVED_JOB_STATUS);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Projects</h1>
        <LinkButton href="/projects/new">New Project</LinkButton>
      </div>

      {jobs.length === 0 ? (
        <p className="text-sm text-gray-500">{archivedCount > 0 ? "No projects besides archived ones." : "No projects yet."}</p>
      ) : (
        <Table>
          <Thead>
            <Th>Project</Th>
            <Th>Title</Th>
            <Th>Client</Th>
            <Th>Status</Th>
          </Thead>
          <tbody>
            {jobs.map((job) => (
              <Tr key={job.id}>
                <Td className="text-gray-500">{projectNumberLabel(job.project_number)}</Td>
                <Td>
                  <Link
                    href={`/projects/${job.id}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    {job.title}
                  </Link>
                </Td>
                <Td>{job.clients?.name ?? "—"}</Td>
                <Td>
                  <StatusBadge status={job.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      {archivedCount > 0 && (
        <p className="mt-4 text-sm">
          <Link
            href={showArchived ? "/projects" : "/projects?archived=1"}
            className="text-emerald-700 hover:underline"
          >
            {showArchived ? "Hide archived projects" : `Show ${plural(archivedCount, "archived project")}`}
          </Link>
        </p>
      )}
    </div>
  );
}

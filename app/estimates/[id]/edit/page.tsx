import { DocumentEdit } from "@/app/documents/document-edit";

export default async function EditEstimatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentEdit id={id} type="estimate" />;
}

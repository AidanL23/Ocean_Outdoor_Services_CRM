import { DocumentEdit } from "@/app/documents/document-edit";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentEdit id={id} type="invoice" />;
}

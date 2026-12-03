import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseView } from "@/components/features/cases/CaseView";

export const metadata: Metadata = { title: "Case" };

export default async function CasePage({ params }: PageProps<"/cases/[caseId]">) {
  const { caseId } = await params;
  const id = Number(caseId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <CaseView key={id} caseId={id} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SarView } from "@/components/features/sars/SarView";

export const metadata: Metadata = { title: "SAR" };

export default async function SarPage({ params }: PageProps<"/sars/[sarId]">) {
  const { sarId } = await params;
  const id = Number(sarId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <SarView key={id} sarId={id} />;
}

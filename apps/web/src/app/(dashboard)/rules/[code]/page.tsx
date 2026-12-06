import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RuleView } from "@/components/features/rules/RuleView";

export const metadata: Metadata = { title: "Rule" };

export default async function RulePage({ params }: PageProps<"/rules/[code]">) {
  const { code } = await params;
  if (!/^[A-Z0-9_]{2,40}$/.test(code)) notFound();
  return <RuleView key={code} code={code} />;
}

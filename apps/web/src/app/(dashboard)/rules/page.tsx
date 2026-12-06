import type { Metadata } from "next";
import { RuleList } from "@/components/features/rules/RuleList";

export const metadata: Metadata = { title: "Rules" };

export default function RulesPage() {
  return <RuleList />;
}

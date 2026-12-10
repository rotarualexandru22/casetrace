import type { Metadata } from "next";
import { Suspense } from "react";
import { CaseList } from "@/components/features/cases/CaseList";
import { Spinner } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Cases" };

export default function CasesPage() {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-4">
          <Spinner label="Loading cases" />
        </div>
      }
    >
      <CaseList />
    </Suspense>
  );
}

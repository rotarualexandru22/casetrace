import type { Metadata } from "next";
import { Suspense } from "react";
import { SarList } from "@/components/features/sars/SarList";
import { Spinner } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "SARs" };

export default function SarsPage() {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-4">
          <Spinner label="Loading SARs" />
        </div>
      }
    >
      <SarList />
    </Suspense>
  );
}

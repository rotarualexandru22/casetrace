import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertQueuePage } from "@/components/features/alerts/AlertQueuePage";
import { Spinner } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Alert queue" };

export default function AlertsPage() {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-4">
          <Spinner label="Loading alerts" />
        </div>
      }
    >
      <AlertQueuePage />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/features/auth/LoginForm";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Badge } from "@/components/ui/Badge";
import { BrandMark } from "@/components/ui/icons";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-full flex-col items-center gap-4 overflow-auto px-4 py-8">
      <div className="flex w-full max-w-md items-center justify-between">
        <Badge tone="signal">Synthetic data</Badge>
        <ThemeToggle />
      </div>
      <Card className="flex w-full max-w-md flex-col gap-4">
        <div className="flex flex-col gap-1 border-b border-rule-hair pb-4">
          <BrandMark className="mb-2 size-8" />
          <h1 className="text-title font-extrabold tracking-[-0.015em]">Sign in to CaseTrace</h1>
          <p className="text-ink-secondary">
            Transaction monitoring where every alert shows the evidence that made it fire. All data
            is synthetic.
          </p>
        </div>
        <Suspense fallback={<Spinner label="Loading" />}>
          <LoginForm />
        </Suspense>
      </Card>
    </main>
  );
}

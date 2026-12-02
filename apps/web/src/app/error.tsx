"use client";

import { Button } from "@/components/ui/Button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-start gap-2 p-8">
      <h1 className="font-serif text-xl font-semibold">Something went wrong</h1>
      <p className="text-ink-secondary">The page could not be shown.</p>
      <Button variant="primary" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-2 p-8">
      <h1 className="font-serif text-xl font-semibold">Page not found</h1>
      <p className="text-ink-secondary">There is no page at this address.</p>
      <Link href="/alerts" className="text-blue underline">
        Go to the alert queue
      </Link>
    </main>
  );
}

import Link from "next/link";

// A count that opens the matching filtered list; zero stays plain text, as there is nothing to open.
export function CountLink({ value, href, label }: { value: number; href: string; label: string }) {
  if (value === 0) return <>0</>;
  return (
    <Link href={href} aria-label={label} className="underline">
      {value}
    </Link>
  );
}

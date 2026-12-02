import { useId, type ReactNode } from "react";

// A numbered section of the working paper; the numbers give the reading order.
export function DrawerSection({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 px-4 pt-6">
      <h3 id={id} className="flex gap-2 border-b-2 border-accent pb-1 text-sm font-semibold">
        <span>{number}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

// Label and value pairs in two aligned columns.
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,max-content)_1fr] gap-x-4 gap-y-1">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-secondary">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

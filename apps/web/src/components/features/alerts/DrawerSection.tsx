import { useId, type ReactNode } from "react";

// A numbered section of the working paper; the numbers give the reading order.
export function DrawerSection({
  number,
  title,
  children,
  inset = "px-5",
}: {
  number: number;
  title: string;
  children: ReactNode;
  // Side padding: the drawer uses px-5, a full page matches its header with px-6.
  inset?: string;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-2.5 pt-6 ${inset}`}>
      <h3
        id={id}
        className="relative flex items-center gap-2 border-b border-rule-hair pb-1.5 text-sm font-bold"
      >
        <span
          aria-hidden="true"
          className="grid size-5 place-items-center rounded-full bg-band text-xs text-ink-secondary"
        >
          {number}
        </span>
        <span className="sr-only">{number}. </span>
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

import type { ComponentProps } from "react";

// Ruled schedule styles: banded header closed by a heavy rule, hair rules between rows.
export function Table({ className = "", ...props }: ComponentProps<"table">) {
  return <table className={`w-full border-collapse text-left ${className}`} {...props} />;
}

export function Th({ className = "", ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={`sticky top-0 z-10 h-8 border-b-2 border-accent bg-band px-2 text-xs font-semibold whitespace-nowrap text-ink-secondary ${className}`}
      {...props}
    />
  );
}

// A row's first cell that names the row for screen readers, styled like a data cell.
export function RowTh({
  className = "",
  strong = false,
  ...props
}: ComponentProps<"th"> & { strong?: boolean }) {
  return (
    <th
      scope="row"
      className={`h-8 border-b border-rule-hair px-2 py-1 text-left ${strong ? "font-semibold" : "font-normal"} ${className}`}
      {...props}
    />
  );
}

export function Td({ className = "", ...props }: ComponentProps<"td">) {
  return <td className={`h-8 border-b border-rule-hair px-2 py-1 ${className}`} {...props} />;
}

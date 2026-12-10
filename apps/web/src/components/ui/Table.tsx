import type { ComponentProps } from "react";

// Dense table styles: banded header with small uppercase labels, hair rules between rows.
// Relative, so a screen-reader caption stays inside the scroll box it belongs to.
export function Table({ className = "", ...props }: ComponentProps<"table">) {
  return <table className={`relative w-full border-collapse text-left ${className}`} {...props} />;
}

export function Th({ className = "", ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={`sticky top-0 z-10 h-8 border-b border-rule-control/60 bg-band px-2 text-label font-semibold tracking-[0.06em] whitespace-nowrap text-ink-secondary uppercase ${className}`}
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

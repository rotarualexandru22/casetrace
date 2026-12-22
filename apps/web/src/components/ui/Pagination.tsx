import { Button } from "./Button";
import { controlFocusClasses, singleLineClasses } from "./Field";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

export function Pagination({
  page,
  pageSize,
  total,
  pageSizes,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  pageSizes: readonly number[];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : Math.min((page - 1) * pageSize + 1, total);
  const last = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-rule-hair bg-paper px-6 py-1.5"
    >
      <p>
        {first} to {last} of {total}
      </p>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1 text-ink-secondary">
          Rows
          <select
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className={`${singleLineClasses} cursor-pointer rounded-sm border border-rule-control bg-paper px-1.5 text-ink transition-[border-color,box-shadow] duration-150 hover:border-ink-secondary ${controlFocusClasses}`}
          >
            {pageSizes.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <Button disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeftIcon />
        </Button>
        <span>
          Page {page} of {pages}
        </span>
        <Button disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRightIcon />
        </Button>
      </div>
    </nav>
  );
}

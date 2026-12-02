import type { Paginated, PaginationQuery } from "@casetrace/shared";

// Rows to skip for a 1-based page.
export function offsetFor({ page, pageSize }: PaginationQuery): number {
  return (page - 1) * pageSize;
}

// Wraps one page of rows in the standard envelope.
export function toPage<T>(data: T[], total: number, query: PaginationQuery): Paginated<T> {
  return {
    data,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

// Escapes LIKE wildcards so user input is matched literally.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

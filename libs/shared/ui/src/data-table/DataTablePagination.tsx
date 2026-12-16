import type { Table } from "@tanstack/react-table";
import type { ServerPaginationConfig } from "./useDataTable";

export type PageNumberItem = number | "ellipsis";

/**
 * Build a compact numbered page list with ellipses.
 * Example: 1 … 4 5 6 … 20
 */
export function buildPageNumbers(
  currentPage: number,
  pageCount: number,
): PageNumberItem[] {
  if (pageCount <= 0) return [];
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, "ellipsis", pageCount];
  }
  if (currentPage >= pageCount - 2) {
    return [
      1,
      "ellipsis",
      pageCount - 3,
      pageCount - 2,
      pageCount - 1,
      pageCount,
    ];
  }
  return [
    1,
    "ellipsis",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "ellipsis",
    pageCount,
  ];
}

export interface DataTablePaginationProps<TData> {
  table: Table<TData>;
  serverPagination?: ServerPaginationConfig;
}

export function DataTablePagination<TData>({
  table,
  serverPagination,
}: DataTablePaginationProps<TData>) {
  const pageIndex = table.getState().pagination?.pageIndex ?? 0;
  const pageSize = table.getState().pagination?.pageSize ?? 0;
  const total = serverPagination
    ? serverPagination.totalItems
    : table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();
  const start = total ? pageIndex * pageSize + 1 : 0;
  const end = Math.min((pageIndex + 1) * pageSize, total);
  const currentPage = pageIndex + 1;
  const pages = buildPageNumbers(currentPage, pageCount);

  return (
    <div className="pager">
      <span className="muted tiny">
        {total ? `${start}–${end} of ${total}` : "0"} items
      </span>
      <div className="pager-buttons">
        {pages.map((item, index) =>
          item === "ellipsis" ? (
            <span
              className="pager-ellipsis"
              key={`ellipsis-${index}`}
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`btn tiny pager-page ${item === currentPage ? "active" : ""}`}
              aria-current={item === currentPage ? "page" : undefined}
              onClick={() => {
                if (item !== currentPage) table.setPageIndex(item - 1);
              }}
            >
              {item}
            </button>
          ),
        )}
        {!pageCount && <span className="muted tiny">Page 1</span>}
      </div>
    </div>
  );
}

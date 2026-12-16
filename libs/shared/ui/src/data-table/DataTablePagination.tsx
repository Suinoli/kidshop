import type { Table } from "@tanstack/react-table";
import type { ServerPaginationConfig } from "./useDataTable";

export type PageNumberItem = number | "ellipsis";

/**
 * Build a numbered page list with the first few pages, the current page
 * cluster, the last few pages and ellipses for large gaps.
 * Example: 1 2 3 4 … 10 11 12 … 70 71 72
 */
export function buildPageNumbers(
  currentPage: number,
  pageCount: number,
): PageNumberItem[] {
  if (pageCount <= 0) return [];
  if (pageCount <= 10) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const current = Math.min(Math.max(currentPage, 1), pageCount);
  const visible = new Set<number>();

  // Start block: 1 2 3 4
  for (let page = 1; page <= Math.min(4, pageCount); page += 1) {
    visible.add(page);
  }
  // Current cluster: previous, current, next
  for (let page = current - 1; page <= current + 1; page += 1) {
    if (page >= 1 && page <= pageCount) visible.add(page);
  }
  // End block: last three pages
  for (let page = Math.max(1, pageCount - 2); page <= pageCount; page += 1) {
    visible.add(page);
  }

  const pages = Array.from(visible).sort((a, b) => a - b);
  const items: PageNumberItem[] = [];
  let previous = 0;
  for (const page of pages) {
    if (previous && page - previous > 1) items.push("ellipsis");
    items.push(page);
    previous = page;
  }
  return items;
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
        <button
          className="btn tiny pager-nav"
          type="button"
          title="First page"
          aria-label="First page"
          disabled={currentPage <= 1}
          onClick={() => table.setPageIndex(0)}
        >
          &lt;&lt;
        </button>
        <button
          className="btn tiny pager-nav"
          type="button"
          title="Previous page"
          aria-label="Previous page"
          disabled={currentPage <= 1}
          onClick={() => table.previousPage()}
        >
          &lt;
        </button>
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
        <button
          className="btn tiny pager-nav"
          type="button"
          title="Next page"
          aria-label="Next page"
          disabled={currentPage >= pageCount}
          onClick={() => table.nextPage()}
        >
          &gt;
        </button>
        <button
          className="btn tiny pager-nav"
          type="button"
          title="Last page"
          aria-label="Last page"
          disabled={currentPage >= pageCount}
          onClick={() => table.setPageIndex(Math.max(0, pageCount - 1))}
        >
          &gt;&gt;
        </button>
        {!pageCount && <span className="muted tiny">Page 1</span>}
      </div>
    </div>
  );
}

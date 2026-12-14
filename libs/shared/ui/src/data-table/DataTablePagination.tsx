import type { Table } from "@tanstack/react-table";
import type { ServerPaginationConfig } from "./useDataTable";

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

  return (
    <div className="pager">
      <span className="muted tiny">
        {total ? `${start}–${end} of ${total}` : "0"} items
      </span>
      <div className="pager-buttons">
        <button
          className="btn tiny"
          type="button"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          Prev
        </button>
        <span className="muted tiny">
          Page {pageCount ? pageIndex + 1 : 1}
          {pageCount ? ` of ${pageCount}` : ""}
        </span>
        <button
          className="btn tiny"
          type="button"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          Next
        </button>
      </div>
    </div>
  );
}

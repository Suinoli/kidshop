import type * as React from "react";
import { flexRender, type ColumnDef, type Table } from "@tanstack/react-table";
import { useDataTable, type DataTableConfig } from "./useDataTable";
import { DataTablePagination } from "./DataTablePagination";
import { DataTableViewOptions } from "./DataTableViewOptions";

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  config?: DataTableConfig;
  isLoading?: boolean;
  loadingText?: string;
  emptyText?: string;
  getRowClassName?: (row: TData) => string | undefined;
  onRowClick?: (row: TData) => void;
  /** Filters rendered on the left side of the toolbar. */
  renderFilters?: () => React.ReactNode;
  /** Extra actions rendered on the right side of the toolbar. */
  renderToolbar?: (table: Table<TData>) => React.ReactNode;
  renderBulkActions?: (selectedRows: TData[]) => React.ReactNode;
  renderFooter?: () => React.ReactNode;
  /** Show a built-in client-side global search input. */
  showSearch?: boolean;
  searchPlaceholder?: string;
  className?: string;
}

/**
 * Reusable headless data table built on TanStack Table, styled with the
 * shopkid utility classes (`.data-table`, `.pager`, `.search`, `.btn`).
 */
export function DataTable<TData, TValue>({
  columns,
  data,
  config,
  isLoading = false,
  loadingText = "Loading…",
  emptyText = "No results.",
  getRowClassName,
  onRowClick,
  renderFilters,
  renderToolbar,
  renderBulkActions,
  renderFooter,
  showSearch = false,
  searchPlaceholder = "Search…",
  className,
}: DataTableProps<TData, TValue>) {
  const { table, globalFilter, setGlobalFilter, selectedRows } = useDataTable({
    data,
    columns,
    config,
  });

  const enableColumnVisibility = config?.enableColumnVisibility !== false;
  const hasToolbar = Boolean(
    renderFilters ||
      renderToolbar ||
      renderBulkActions ||
      showSearch ||
      enableColumnVisibility,
  );
  const isFiltered =
    globalFilter !== "" || (table.getState().columnFilters?.length ?? 0) > 0;

  return (
    <div className={`data-table-root ${className ?? ""}`.trim()}>
      {hasToolbar && (
        <div className="data-table-toolbar">
          <div className="data-table-toolbar-left">
            {selectedRows.length > 0 && renderBulkActions ? (
              renderBulkActions(selectedRows)
            ) : (
              <>
                {renderFilters?.()}
                {showSearch && (
                  <input
                    className="search compact"
                    placeholder={searchPlaceholder}
                    value={globalFilter}
                    onChange={(e) => setGlobalFilter(e.target.value)}
                  />
                )}
                {isFiltered && (
                  <button
                    className="btn tiny"
                    type="button"
                    onClick={() => {
                      table.resetColumnFilters();
                      setGlobalFilter("");
                    }}
                  >
                    Reset
                  </button>
                )}
              </>
            )}
          </div>
          <div className="data-table-toolbar-right">
            {renderToolbar?.(table)}
            {enableColumnVisibility && <DataTableViewOptions table={table} />}
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="muted pad">{loadingText}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const headerDef = header.column.columnDef.header;
                    return (
                      <th key={header.id}>
                        {header.isPlaceholder ? null : header.column.getCanSort() &&
                          typeof headerDef === "string" &&
                          headerDef ? (
                          <button
                            type="button"
                            className="dt-sort"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {headerDef}
                            <span className="dt-sort-ind">
                              {{
                                asc: "▲",
                                desc: "▼",
                              }[header.column.getIsSorted() as string] ?? "↕"}
                            </span>
                          </button>
                        ) : (
                          flexRender(headerDef, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                const extra = getRowClassName?.(row.original) ?? "";
                return (
                  <tr
                    key={row.id}
                    className={extra || undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {!table.getRowModel().rows.length && (
                <tr>
                  <td colSpan={table.getAllLeafColumns().length} className="muted center pad">
                    {emptyText}
                  </td>
                </tr>
              )}
            </tbody>
            {renderFooter && <tfoot>{renderFooter()}</tfoot>}
          </table>
        </div>
      )}

      {config?.showPagination !== false && (
        <DataTablePagination table={table} serverPagination={config?.serverPagination} />
      )}
    </div>
  );
}

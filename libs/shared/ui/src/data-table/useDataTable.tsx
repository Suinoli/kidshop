import * as React from "react";
import {
  type ColumnDef,
  type ColumnFiltersState,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";

export interface ServerPaginationConfig {
  totalItems: number;
  /** 1-based current page. */
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number, pageSize: number) => void;
}

export interface DataTableConfig {
  showSerialNumber?: boolean;
  showPagination?: boolean;
  enableRowSelection?: boolean;
  enableColumnVisibility?: boolean;
  enableSorting?: boolean;
  enableFiltering?: boolean;
  initialPageSize?: number;
  initialSorting?: SortingState;
  serverPagination?: ServerPaginationConfig;
}

export interface UseDataTableProps<TData, TValue> {
  data: TData[];
  columns: ColumnDef<TData, TValue>[];
  config?: DataTableConfig;
}

/**
 * Headless table state hook (TanStack Table) modelled on the horizon-sync
 * `useDataTable` hook. Supports client or server pagination, sorting, filtering,
 * column visibility, serial numbers and row selection.
 */
export function useDataTable<TData, TValue>({
  data,
  columns,
  config = {},
}: UseDataTableProps<TData, TValue>) {
  const safeData = React.useMemo(() => data ?? [], [data]);
  const safeColumns = React.useMemo(() => columns ?? [], [columns]);
  const {
    showSerialNumber = false,
    showPagination = true,
    enableRowSelection = false,
    enableColumnVisibility = true,
    enableSorting = true,
    enableFiltering = true,
    initialPageSize = 10,
    initialSorting = [],
    serverPagination,
  } = config;

  const isServerPagination = Boolean(serverPagination);

  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [clientPagination, setClientPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: initialPageSize,
  });

  const pagination = React.useMemo<PaginationState>(() => {
    if (serverPagination) {
      return {
        pageIndex: Math.max(serverPagination.currentPage - 1, 0),
        pageSize: serverPagination.pageSize,
      };
    }
    return clientPagination;
  }, [serverPagination, clientPagination]);

  const handlePaginationChange = React.useCallback(
    (updater: ((old: PaginationState) => PaginationState) | PaginationState) => {
      if (serverPagination) {
        const next = typeof updater === "function" ? updater(pagination) : updater;
        serverPagination.onPageChange(next.pageIndex + 1, next.pageSize);
      } else {
        setClientPagination(updater);
      }
    },
    [serverPagination, pagination],
  );

  const serialColumn = React.useMemo<ColumnDef<TData, TValue>>(
    () => ({
      id: "serial",
      header: "S.No.",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const base = serverPagination
          ? (serverPagination.currentPage - 1) * serverPagination.pageSize
          : pagination.pageIndex * pagination.pageSize;
        return <span className="dt-serial">{base + row.index + 1}</span>;
      },
    }),
    [pagination.pageIndex, pagination.pageSize, serverPagination],
  );

  const selectColumn = React.useMemo<ColumnDef<TData, TValue>>(
    () => ({
      id: "select",
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label="Select all rows"
          checked={table.getIsAllPageRowsSelected()}
          ref={(el) => {
            if (el) el.indeterminate = table.getIsSomePageRowsSelected();
          }}
          onChange={(e) => table.toggleAllPageRowsSelected(e.target.checked)}
        />
      ),
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label="Select row"
          checked={row.getIsSelected()}
          onChange={(e) => row.toggleSelected(e.target.checked)}
        />
      ),
    }),
    [],
  );

  const finalColumns = React.useMemo(() => {
    let cols = [...safeColumns];
    if (showSerialNumber) cols = [serialColumn, ...cols];
    if (enableRowSelection) cols = [selectColumn, ...cols];
    return cols;
  }, [safeColumns, showSerialNumber, enableRowSelection, serialColumn, selectColumn]);

  const table = useReactTable({
    data: safeData,
    columns: finalColumns,
    state: {
      sorting: enableSorting ? sorting : undefined,
      columnFilters: enableFiltering ? columnFilters : undefined,
      columnVisibility: enableColumnVisibility ? columnVisibility : undefined,
      rowSelection: enableRowSelection ? rowSelection : {},
      globalFilter: enableFiltering ? globalFilter : undefined,
      pagination: showPagination ? pagination : undefined,
    },
    onSortingChange: enableSorting ? setSorting : undefined,
    onColumnFiltersChange: enableFiltering ? setColumnFilters : undefined,
    onColumnVisibilityChange: enableColumnVisibility ? setColumnVisibility : undefined,
    onRowSelectionChange: enableRowSelection ? setRowSelection : undefined,
    onGlobalFilterChange: enableFiltering ? setGlobalFilter : undefined,
    onPaginationChange: showPagination ? handlePaginationChange : undefined,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: enableSorting ? getSortedRowModel() : undefined,
    getFilteredRowModel: enableFiltering ? getFilteredRowModel() : undefined,
    getPaginationRowModel:
      showPagination && !isServerPagination ? getPaginationRowModel() : undefined,
    enableRowSelection,
    enableSorting,
    manualPagination: isServerPagination,
    pageCount:
      isServerPagination && serverPagination
        ? Math.max(
            Math.ceil(serverPagination.totalItems / serverPagination.pageSize),
            safeData.length > 0 ? 1 : 0,
          )
        : undefined,
  });

  const selectedRows = React.useMemo<TData[]>(() => {
    if (!enableRowSelection) return [];
    return table.getFilteredSelectedRowModel().rows.map((row) => row.original);
  }, [enableRowSelection, table]);

  const resetSelection = React.useCallback(() => setRowSelection({}), []);
  const resetFilters = React.useCallback(() => {
    setColumnFilters([]);
    setGlobalFilter("");
  }, []);

  return {
    table,
    selectedRows,
    globalFilter,
    setGlobalFilter,
    resetSelection,
    resetFilters,
  };
}

import type { Column } from "@tanstack/react-table";

export interface DataTableColumnHeaderProps<TData, TValue> {
  column: Column<TData, TValue>;
  title: string;
}

/** Sortable column header button (lightweight, no icon library required). */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <span>{title}</span>;
  }
  const sorted = column.getIsSorted();
  return (
    <button
      type="button"
      className="dt-sort"
      onClick={column.getToggleSortingHandler()}
    >
      {title}
      <span className="dt-sort-ind">
        {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"}
      </span>
    </button>
  );
}

import type { Table } from "@tanstack/react-table";

export function DataTableViewOptions<TData>({ table }: { table: Table<TData> }) {
  const hideable = table.getAllLeafColumns().filter((column) => column.getCanHide());
  if (!hideable.length) return null;

  return (
    <details className="dt-view-options">
      <summary className="btn tiny">Columns</summary>
      <div className="dt-view-options-menu">
        {hideable.map((column) => (
          <label key={column.id} className="dt-view-option">
            <input
              type="checkbox"
              checked={column.getIsVisible()}
              onChange={column.getToggleVisibilityHandler()}
            />
            {typeof column.columnDef.header === "string" && column.columnDef.header
              ? column.columnDef.header
              : column.id}
          </label>
        ))}
      </div>
    </details>
  );
}

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useCustomerSummary, useCustomers } from "@shopkid/api";
import type { Customer } from "@shopkid/schemas";
import { formatINR } from "@shopkid/state";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";

function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function CrmView({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 25;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [deferredSearch]);

  const { data: customerPage, isLoading } = useCustomers(
    shopId,
    deferredSearch,
    page,
    PAGE_SIZE,
  );
  const { data: summary } = useCustomerSummary(shopId);
  const [sorting, setSorting] = useState<SortingState>([{ id: "lastVisit", desc: true }]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = customerPage?.items ?? [];
  const listTotal = customerPage?.total ?? 0;

  useEffect(() => {
    setSelectedId(rows[0]?.id ?? null);
  }, [customerPage]);
  const total = summary?.total ?? 0;
  const repeatRate = summary?.repeatRate ?? 0;
  const newThisMonth = summary?.newThisMonth ?? 0;
  const avgSpend = summary?.avgSpend ?? 0;

  const columns = useMemo<ColumnDef<Customer>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Customer",
        cell: (info) => (
          <div>
            <p className="strong">{info.getValue<string>()}</p>
            <p className="muted tiny">{info.row.original.mobile}</p>
          </div>
        ),
      },
      {
        accessorKey: "visits",
        header: "Visits",
        cell: (info) => <span className="badge">{info.getValue<number>()}</span>,
      },
      {
        accessorKey: "lastVisit",
        header: "Last visit",
        cell: (info) => fmtDate(info.getValue<string>()),
      },
      {
        accessorKey: "totalSpend",
        header: "Lifetime spend",
        cell: (info) => <span className="strong">{formatINR(info.getValue<number>())}</span>,
      },
      { accessorKey: "preferredCategory", header: "Prefers" },
    ],
    [],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const selected = rows.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="crm-grid">
      <section className="crm-main">
        <div className="stat-row">
          <div className="stat">
            <p className="muted small">Total customers</p>
            <p className="stat-value">{total}</p>
          </div>
          <div className="stat">
            <p className="muted small">Repeat buyers</p>
            <p className="stat-value">{repeatRate}%</p>
          </div>
          <div className="stat">
            <p className="muted small">New this month</p>
            <p className="stat-value">{newThisMonth}</p>
          </div>
          <div className="stat">
            <p className="muted small">Avg. lifetime spend</p>
            <p className="stat-value">{formatINR(avgSpend)}</p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Customers · per-shop relationship</h2>
            <input
              className="search compact"
              placeholder="Search name or phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {isLoading ? (
            <p className="muted pad">Loading customers…</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th key={header.id} onClick={header.column.getToggleSortingHandler()}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {{ asc: " ▲", desc: " ▼" }[header.column.getIsSorted() as string] ?? ""}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className={row.original.id === selectedId ? "selected" : ""}
                      onClick={() => setSelectedId(row.original.id)}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {!table.getRowModel().rows.length && (
                    <tr>
                      <td colSpan={columns.length} className="muted center pad">
                        No customers for this shop yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <div className="pager">
            <span className="muted tiny">
              {listTotal
                ? `${(customerPage?.offset ?? 0) + 1}–${Math.min((customerPage?.offset ?? 0) + PAGE_SIZE, listTotal)} of ${listTotal}`
                : "0"}{" "}
              customers
            </span>
            <div className="pager-buttons">
              <button className="btn tiny" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              <span className="muted tiny">Page {page}</span>
              <button
                className="btn tiny"
                disabled={page * PAGE_SIZE >= listTotal}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </section>

      <aside className="panel crm-detail">
        {!selected && <p className="muted pad">Select a customer.</p>}
        {selected && (
          <>
            <div className="panel-head">
              <h2>{selected.name}</h2>
              <span className="muted tiny">{selected.mobile}</span>
            </div>
            <div className="detail-stats">
              <div>
                <p className="stat-value">{selected.visits}</p>
                <p className="muted tiny">Visits</p>
              </div>
              <div>
                <p className="stat-value">{selected.orders}</p>
                <p className="muted tiny">Orders</p>
              </div>
              <div>
                <p className="stat-value">{formatINR(selected.totalSpend)}</p>
                <p className="muted tiny">Spend</p>
              </div>
            </div>
            <p className="muted small">
              Last visit <strong>{fmtDate(selected.lastVisit)}</strong> · prefers{" "}
              {selected.preferredCategory}
            </p>
            {selected.notes && <p className="note">📝 {selected.notes}</p>}
            <h3 className="subhead">Visit history</h3>
            <div className="history">
              {selected.history.map((h) => (
                <div className="history-row" key={`${h.date}-${h.amount}`}>
                  <span>{fmtDate(h.date)}</span>
                  <span className="muted">{h.items} item(s)</span>
                  <span className="strong">{formatINR(h.amount)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

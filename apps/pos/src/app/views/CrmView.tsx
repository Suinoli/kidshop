import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  useCustomerSummary,
  useCustomers,
  useCustomerTags,
  useUpdateCustomer,
} from "@shopkid/api";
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

type CustomerDraft = {
  name: string;
  phone: string;
  email: string;
  company: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  notes: string;
  tags: string[];
};

export function CrmView({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 25;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [tagFilter, setTagFilter] = useState("");
  useEffect(() => {
    setPage(1);
  }, [deferredSearch, tagFilter]);

  const { data: customerPage, isLoading } = useCustomers(
    shopId,
    deferredSearch,
    page,
    PAGE_SIZE,
    tagFilter,
  );
  const { data: summary } = useCustomerSummary(shopId);
  const { data: tagStats } = useCustomerTags(shopId);
  const [sorting, setSorting] = useState<SortingState>([{ id: "lastVisit", desc: true }]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [draft, setDraft] = useState<CustomerDraft | null>(null);
  const [newTag, setNewTag] = useState("");
  const [editError, setEditError] = useState("");
  const updateCustomer = useUpdateCustomer();

  const openEditor = (customer: Customer) => {
    setSelectedId(customer.id);
    setEditingCustomer(customer);
    setDraft({
      name: customer.name,
      phone: customer.mobile,
      email: customer.email ?? "",
      company: customer.company ?? "",
      addressLine1: customer.addressLine1 ?? "",
      addressLine2: customer.addressLine2 ?? "",
      city: customer.city ?? "",
      state: customer.state ?? "",
      pincode: customer.pincode ?? "",
      country: customer.country ?? "",
      notes: customer.notes ?? "",
      tags: customer.tags,
    });
    setNewTag("");
    setEditError("");
  };

  const closeEditor = () => {
    setEditingCustomer(null);
    setDraft(null);
    setNewTag("");
    setEditError("");
  };

  const patchDraft = (patch: Partial<CustomerDraft>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  const addTag = () => {
    const tag = newTag.trim();
    if (!tag || !draft) return;
    if (draft.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setNewTag("");
      return;
    }
    patchDraft({ tags: [...draft.tags, tag] });
    setNewTag("");
  };

  const removeTag = (tag: string) =>
    patchDraft({ tags: (draft?.tags ?? []).filter((t) => t !== tag) });

  const saveCustomer = () => {
    if (!editingCustomer || !draft) return;
    if (!draft.name.trim()) {
      setEditError("Name cannot be empty");
      return;
    }
    updateCustomer.mutate(
      {
        shopId,
        customerId: editingCustomer.id,
        name: draft.name.trim(),
        phone: draft.phone.trim(),
        email: draft.email.trim(),
        company: draft.company.trim(),
        addressLine1: draft.addressLine1.trim(),
        addressLine2: draft.addressLine2.trim(),
        city: draft.city.trim(),
        state: draft.state.trim(),
        pincode: draft.pincode.trim(),
        country: draft.country.trim(),
        notes: draft.notes.trim(),
        tags: draft.tags,
      },
      {
        onSuccess: () => closeEditor(),
        onError: (error) => setEditError(error.message),
      },
    );
  };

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
        id: "tags",
        header: "Tags",
        cell: (info) => (
          <div className="crm-tags">
            {info.row.original.tags.length ? (
              info.row.original.tags.map((tag) => (
                <span className="tag-chip" key={tag}>
                  {tag}
                </span>
              ))
            ) : (
              <span className="muted tiny">—</span>
            )}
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
      {
        id: "actions",
        header: "",
        cell: (info) => (
          <button
            className="btn tiny"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              openEditor(info.row.original);
            }}
          >
            Edit
          </button>
        ),
      },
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
            <div className="panel-head-actions">
              <select
                className="search compact"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
              >
                <option value="">All tags</option>
                {(tagStats ?? []).map((stat) => (
                  <option key={stat.tag} value={stat.tag}>
                    {stat.tag} ({stat.count})
                  </option>
                ))}
              </select>
              <input
                className="search compact"
                placeholder="Search name, phone or tag…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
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
              <button
                className="btn tiny"
                type="button"
                onClick={() => openEditor(selected)}
              >
                Edit details
              </button>
            </div>
            <p className="muted tiny">📞 {selected.mobile}</p>
            {selected.email && <p className="muted tiny">✉️ {selected.email}</p>}
            {selected.tags.length > 0 && (
              <div className="crm-tags detail-tags">
                {selected.tags.map((tag) => (
                  <span className="tag-chip" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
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
              Last visit <strong>{fmtDate(selected.lastVisit)}</strong>
              {selected.city ? ` · ${selected.city}` : ""}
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

      {editingCustomer && draft && (
        <div className="modal-backdrop" onClick={closeEditor}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Edit customer · {editingCustomer.name}</h2>
              <button className="link" type="button" onClick={closeEditor}>
                ✕
              </button>
            </div>
            <div className="modal-grid">
              <label>
                <span>Name</span>
                <input
                  value={draft.name}
                  onChange={(e) => patchDraft({ name: e.target.value })}
                />
              </label>
              <label>
                <span>Phone</span>
                <input
                  value={draft.phone}
                  onChange={(e) => patchDraft({ phone: e.target.value })}
                />
              </label>
              <label>
                <span>Email</span>
                <input
                  value={draft.email}
                  onChange={(e) => patchDraft({ email: e.target.value })}
                />
              </label>
              <label>
                <span>Company</span>
                <input
                  value={draft.company}
                  onChange={(e) => patchDraft({ company: e.target.value })}
                />
              </label>
              <label>
                <span>Address line 1</span>
                <input
                  value={draft.addressLine1}
                  onChange={(e) => patchDraft({ addressLine1: e.target.value })}
                />
              </label>
              <label>
                <span>Address line 2</span>
                <input
                  value={draft.addressLine2}
                  onChange={(e) => patchDraft({ addressLine2: e.target.value })}
                />
              </label>
              <label>
                <span>City</span>
                <input
                  value={draft.city}
                  onChange={(e) => patchDraft({ city: e.target.value })}
                />
              </label>
              <label>
                <span>State</span>
                <input
                  value={draft.state}
                  onChange={(e) => patchDraft({ state: e.target.value })}
                />
              </label>
              <label>
                <span>Pincode</span>
                <input
                  value={draft.pincode}
                  onChange={(e) => patchDraft({ pincode: e.target.value })}
                />
              </label>
              <label>
                <span>Country</span>
                <input
                  value={draft.country}
                  onChange={(e) => patchDraft({ country: e.target.value })}
                />
              </label>
            </div>

            <div className="product-tags-editor">
              <span className="muted tiny">Tags</span>
              <div className="tag-chips">
                {draft.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="tag-chip"
                    onClick={() => removeTag(tag)}
                  >
                    {tag} ×
                  </button>
                ))}
                {!draft.tags.length && (
                  <span className="muted tiny">No tags yet</span>
                )}
              </div>
              <div className="inline-fields">
                <input
                  placeholder="Add tag (e.g. women, top, varthur, SDA)…"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <button className="btn tiny" type="button" onClick={addTag}>
                  Add tag
                </button>
              </div>
              {(tagStats ?? []).filter(
                (stat) =>
                  !draft.tags.some(
                    (t) => t.toLowerCase() === stat.tag.toLowerCase(),
                  ),
              ).length > 0 && (
                <div className="tag-suggestions">
                  {(tagStats ?? [])
                    .filter(
                      (stat) =>
                        !draft.tags.some(
                          (t) => t.toLowerCase() === stat.tag.toLowerCase(),
                        ),
                    )
                    .map((stat) => (
                      <button
                        key={stat.tag}
                        type="button"
                        className="tag-chip suggestion"
                        onClick={() => patchDraft({ tags: [...draft.tags, stat.tag] })}
                      >
                        + {stat.tag}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <label className="modal-note">
              <span>Notes</span>
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(e) => patchDraft({ notes: e.target.value })}
              />
            </label>

            {editError && <p className="notice error">{editError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={saveCustomer}
                disabled={updateCustomer.isPending}
              >
                {updateCustomer.isPending ? "Saving…" : "Save changes"}
              </button>
              <button className="btn" type="button" onClick={closeEditor}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

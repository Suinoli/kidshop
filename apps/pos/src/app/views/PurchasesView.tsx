import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  useCreatePurchase,
  usePurchaseSummary,
  usePurchases,
  useUpdatePurchase,
} from "@shopkid/api";
import type {
  Purchase,
  PurchaseCategory,
  PurchaseInput,
  PurchaseStatus,
} from "@shopkid/schemas";
import { formatINR, formatINRExact } from "@shopkid/state";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { emailUrl, whatsappUrl } from "../lib/invoice";

const PAGE_SIZE = 15;

const STATUS_OPTIONS: { value: PurchaseStatus; label: string }[] = [
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "cancelled", label: "Cancelled" },
  { value: "draft", label: "Draft" },
];

const CATEGORY_OPTIONS: { value: PurchaseCategory; label: string }[] = [
  { value: "store", label: "Store" },
  { value: "assets", label: "Assets" },
  { value: "miscellaneous", label: "Miscellaneous" },
];

const STATUS_LABEL: Record<PurchaseStatus, string> = {
  paid: "Paid",
  pending: "Pending",
  cancelled: "Cancelled",
  draft: "Draft",
};

const CATEGORY_LABEL: Record<PurchaseCategory, string> = {
  store: "Store",
  assets: "Assets",
  miscellaneous: "Miscellaneous",
};

const STATUS_BADGE: Record<PurchaseStatus, string> = {
  paid: "badge mint",
  pending: "badge pending",
  cancelled: "badge danger",
  draft: "badge neutral",
};

function isoToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function fmtDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function purchaseShareText(purchase: Purchase) {
  return [
    `Purchase ${purchase.reference}`,
    `Vendor: ${purchase.vendorName}`,
    `Category: ${CATEGORY_LABEL[purchase.category]}`,
    `Amount: ${formatINRExact(purchase.amount)}`,
    `Status: ${STATUS_LABEL[purchase.status]}`,
    `Date: ${fmtDate(purchase.purchaseDate)}`,
    ...(purchase.billNumber ? [`Bill no: ${purchase.billNumber}`] : []),
    ...(purchase.paymentMethod
      ? [`Payment: ${purchase.paymentMethod}`]
      : []),
    ...(purchase.description ? [`Description: ${purchase.description}`] : []),
    ...(purchase.notes ? [`Notes: ${purchase.notes}`] : []),
  ].join("\n");
}

type PurchaseDraft = {
  vendorName: string;
  vendorPhone: string;
  category: PurchaseCategory;
  description: string;
  billNumber: string;
  amount: string;
  status: PurchaseStatus;
  purchaseDate: string;
  paymentMethod: string;
  notes: string;
};

function emptyDraft(): PurchaseDraft {
  return {
    vendorName: "",
    vendorPhone: "",
    category: "store",
    description: "",
    billNumber: "",
    amount: "",
    status: "draft",
    purchaseDate: isoToday(),
    paymentMethod: "",
    notes: "",
  };
}

export function PurchasesView({ shopId }: { shopId: string }) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<PurchaseStatus | "">("");
  const [categoryFilter, setCategoryFilter] = useState<PurchaseCategory | "">("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, statusFilter, categoryFilter]);

  const { data: purchasePage, isLoading } = usePurchases(
    shopId,
    deferredSearch,
    statusFilter,
    categoryFilter,
    page,
    PAGE_SIZE,
  );
  const { data: summary } = usePurchaseSummary(shopId);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [draft, setDraft] = useState<PurchaseDraft>(emptyDraft());
  const [formError, setFormError] = useState("");
  const [viewing, setViewing] = useState<Purchase | null>(null);

  const createPurchase = useCreatePurchase();
  const updatePurchase = useUpdatePurchase();
  const saving = createPurchase.isPending || updatePurchase.isPending;

  const rows = purchasePage?.items ?? [];
  const listTotal = purchasePage?.total ?? 0;

  const patchDraft = (patch: Partial<PurchaseDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const openCreate = () => {
    setEditing(null);
    setDraft(emptyDraft());
    setFormError("");
    setShowForm(true);
  };

  const openEdit = (purchase: Purchase) => {
    setEditing(purchase);
    setDraft({
      vendorName: purchase.vendorName,
      vendorPhone: purchase.vendorPhone ?? "",
      category: purchase.category,
      description: purchase.description,
      billNumber: purchase.billNumber,
      amount: String(purchase.amount),
      status: purchase.status,
      purchaseDate: purchase.purchaseDate ?? isoToday(),
      paymentMethod: purchase.paymentMethod,
      notes: purchase.notes,
    });
    setFormError("");
    setShowForm(true);
  };

  const savePurchase = () => {
    if (!draft.vendorName.trim()) {
      setFormError("Vendor name is required");
      return;
    }
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError("Enter a valid amount");
      return;
    }
    const input: PurchaseInput = {
      vendorName: draft.vendorName.trim(),
      vendorPhone: draft.vendorPhone.trim(),
      category: draft.category,
      description: draft.description.trim(),
      billNumber: draft.billNumber.trim(),
      amount,
      status: draft.status,
      purchaseDate: draft.purchaseDate || isoToday(),
      paymentMethod: draft.paymentMethod.trim(),
      notes: draft.notes.trim(),
    };
    const options = {
      onSuccess: (saved: Purchase) => {
        setShowForm(false);
        setEditing(null);
        setPage(1);
        setNotice(`${saved.reference} saved`);
      },
      onError: (error: Error) => setFormError(error.message),
    };
    if (editing) {
      updatePurchase.mutate(
        { shopId, purchaseId: editing.id, input },
        options,
      );
    } else {
      createPurchase.mutate({ shopId, input }, options);
    }
  };

  const copyShareText = async (purchase: Purchase) => {
    try {
      await navigator.clipboard.writeText(purchaseShareText(purchase));
      setNotice("Purchase details copied");
    } catch {
      setNotice("Could not copy purchase details");
    }
  };

  const columns = useMemo<ColumnDef<Purchase>[]>(
    () => [
      {
        id: "reference",
        header: "Reference",
        enableSorting: false,
        cell: (info) => (
          <div>
            <p className="strong">{info.row.original.reference}</p>
            {info.row.original.billNumber && (
              <p className="muted tiny">Bill {info.row.original.billNumber}</p>
            )}
          </div>
        ),
      },
      {
        id: "purchaseDate",
        header: "Date",
        enableSorting: false,
        cell: (info) => (
          <span className="muted">{fmtDate(info.row.original.purchaseDate)}</span>
        ),
      },
      {
        id: "vendorName",
        header: "Vendor",
        enableSorting: false,
        cell: (info) => (
          <div>
            <p className="strong">{info.row.original.vendorName}</p>
            {info.row.original.vendorPhone && (
              <p className="muted tiny">{info.row.original.vendorPhone}</p>
            )}
          </div>
        ),
      },
      {
        id: "category",
        header: "Category",
        enableSorting: false,
        cell: (info) => (
          <span className="tag-chip">
            {CATEGORY_LABEL[info.row.original.category]}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        enableSorting: false,
        cell: (info) => (
          <span className={STATUS_BADGE[info.row.original.status]}>
            {STATUS_LABEL[info.row.original.status]}
          </span>
        ),
      },
      {
        id: "amount",
        header: "Amount",
        enableSorting: false,
        cell: (info) => (
          <span className="strong right">
            {formatINRExact(info.row.original.amount)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        enableHiding: false,
        cell: (info) => {
          const purchase = info.row.original;
          return (
            <div className="row-actions compact">
              <button
                className="btn tiny"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setViewing(purchase);
                }}
              >
                View
              </button>
              <button
                className="btn tiny"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  openEdit(purchase);
                }}
              >
                Edit
              </button>
              <button
                className="btn tiny"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setViewing(purchase);
                }}
              >
                Share
              </button>
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="orders-view">
      <div className="stat-row">
        <div className="stat">
          <p className="muted small">Total purchases</p>
          <p className="stat-value">
            {formatINR(summary?.totalValue ?? 0)}
          </p>
          <p className="muted tiny">{summary?.total ?? 0} record(s)</p>
        </div>
        <div className="stat">
          <p className="muted small">Paid</p>
          <p className="stat-value">{formatINR(summary?.paidValue ?? 0)}</p>
          <p className="muted tiny">{summary?.paidCount ?? 0} purchase(s)</p>
        </div>
        <div className="stat">
          <p className="muted small">Pending</p>
          <p className="stat-value">{formatINR(summary?.pendingValue ?? 0)}</p>
          <p className="muted tiny">{summary?.pendingCount ?? 0} purchase(s)</p>
        </div>
        <div className="stat">
          <p className="muted small">Drafts</p>
          <p className="stat-value">{summary?.draftCount ?? 0}</p>
          <p className="muted tiny">
            {formatINR(summary?.draftsValue ?? 0)}
          </p>
        </div>
      </div>

      {notice && <p className="notice success">{notice}</p>}

      <section className="panel">
        <div className="panel-head">
          <h2>Purchases · vendors</h2>
          <button className="btn tiny primary" type="button" onClick={openCreate}>
            + Add purchase
          </button>
        </div>

        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          loadingText="Loading purchases…"
          emptyText="No purchases found. Add your first vendor purchase."
          onRowClick={(purchase) => setViewing(purchase)}
          config={{
            enableFiltering: false,
            enableSorting: false,
            enableColumnVisibility: true,
            serverPagination: {
              totalItems: listTotal,
              currentPage: page,
              pageSize: PAGE_SIZE,
              onPageChange: (nextPage) => setPage(nextPage),
            },
          }}
          renderFilters={() => (
            <>
              <input
                className="search compact"
                placeholder="Search vendor, reference, bill or notes…"
                value={search}
                onChange={(event) => {
                  setNotice("");
                  setSearch(event.target.value);
                }}
              />
              <select
                className="search compact"
                value={statusFilter}
                onChange={(event) => {
                  setNotice("");
                  setStatusFilter(event.target.value as PurchaseStatus | "");
                }}
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                className="search compact"
                value={categoryFilter}
                onChange={(event) => {
                  setNotice("");
                  setCategoryFilter(event.target.value as PurchaseCategory | "");
                }}
              >
                <option value="">All categories</option>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </>
          )}
        />
      </section>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{editing ? `Edit ${editing.reference}` : "Add purchase"}</h2>
              <button className="link" type="button" onClick={() => setShowForm(false)}>
                ✕
              </button>
            </div>

            <div className="modal-grid">
              <label>
                Vendor name *
                <input
                  value={draft.vendorName}
                  onChange={(event) => patchDraft({ vendorName: event.target.value })}
                  placeholder="Vendor / supplier name"
                />
              </label>
              <label>
                Vendor phone
                <input
                  value={draft.vendorPhone}
                  onChange={(event) => patchDraft({ vendorPhone: event.target.value })}
                  placeholder="Phone number"
                />
              </label>
              <label>
                Category
                <select
                  value={draft.category}
                  onChange={(event) =>
                    patchDraft({ category: event.target.value as PurchaseCategory })
                  }
                >
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={draft.status}
                  onChange={(event) =>
                    patchDraft({ status: event.target.value as PurchaseStatus })
                  }
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Amount *
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.amount}
                  onChange={(event) => patchDraft({ amount: event.target.value })}
                  placeholder="0.00"
                />
              </label>
              <label>
                Purchase date
                <input
                  type="date"
                  value={draft.purchaseDate}
                  onChange={(event) =>
                    patchDraft({ purchaseDate: event.target.value })
                  }
                />
              </label>
              <label>
                Bill number
                <input
                  value={draft.billNumber}
                  onChange={(event) => patchDraft({ billNumber: event.target.value })}
                  placeholder="Vendor invoice / bill no."
                />
              </label>
              <label>
                Payment method
                <input
                  value={draft.paymentMethod}
                  onChange={(event) =>
                    patchDraft({ paymentMethod: event.target.value })
                  }
                  placeholder="Cash, UPI, Bank transfer…"
                />
              </label>
            </div>

            <label className="modal-note">
              Description
              <input
                value={draft.description}
                onChange={(event) =>
                  patchDraft({ description: event.target.value })
                }
                placeholder="What was purchased?"
              />
            </label>
            <label className="modal-note">
              Notes
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(event) => patchDraft({ notes: event.target.value })}
                placeholder="Any additional details…"
              />
            </label>

            {formError && <p className="notice error">{formError}</p>}

            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                disabled={saving}
                onClick={savePurchase}
              >
                {saving ? "Saving…" : editing ? "Save changes" : "Add purchase"}
              </button>
              <button className="btn" type="button" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{viewing.reference}</h2>
              <button className="link" type="button" onClick={() => setViewing(null)}>
                ✕
              </button>
            </div>

            <div className="detail-stats">
              <div>
                <p className="stat-value">{formatINR(viewing.amount)}</p>
                <p className="muted tiny">Amount</p>
              </div>
              <div>
                <p className="stat-value">
                  <span className={STATUS_BADGE[viewing.status]}>
                    {STATUS_LABEL[viewing.status]}
                  </span>
                </p>
                <p className="muted tiny">Status</p>
              </div>
              <div>
                <p className="stat-value">{CATEGORY_LABEL[viewing.category]}</p>
                <p className="muted tiny">Category</p>
              </div>
            </div>

            <div className="modal-grid">
              <div>
                <p className="muted tiny">Vendor</p>
                <p className="strong">{viewing.vendorName}</p>
                {viewing.vendorPhone && (
                  <p className="muted tiny">{viewing.vendorPhone}</p>
                )}
              </div>
              <div>
                <p className="muted tiny">Purchase date</p>
                <p className="strong">{fmtDate(viewing.purchaseDate)}</p>
              </div>
              {viewing.billNumber && (
                <div>
                  <p className="muted tiny">Bill number</p>
                  <p className="strong">{viewing.billNumber}</p>
                </div>
              )}
              {viewing.paymentMethod && (
                <div>
                  <p className="muted tiny">Payment method</p>
                  <p className="strong">{viewing.paymentMethod}</p>
                </div>
              )}
            </div>

            {viewing.description && (
              <p className="muted small">
                <strong>Description:</strong> {viewing.description}
              </p>
            )}
            {viewing.notes && (
              <p className="muted small">
                <strong>Notes:</strong> {viewing.notes}
              </p>
            )}

            <div className="row-actions">
              <a
                className="btn tiny"
                href={whatsappUrl(purchaseShareText(viewing))}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
              <a
                className="btn tiny"
                href={emailUrl(
                  purchaseShareText(viewing),
                  `Purchase ${viewing.reference}`,
                )}
              >
                Email
              </a>
              <button
                className="btn tiny"
                type="button"
                onClick={() => copyShareText(viewing)}
              >
                Copy details
              </button>
              <button
                className="btn tiny primary"
                type="button"
                onClick={() => {
                  const purchase = viewing;
                  setViewing(null);
                  openEdit(purchase);
                }}
              >
                Edit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

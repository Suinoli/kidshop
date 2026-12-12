import { useEffect, useState } from "react";
import { usePosSales, useShops, useUpdatePosSale } from "@shopkid/api";
import type { PosSale } from "@shopkid/schemas";
import { formatINR } from "@shopkid/state";
import { buildInvoiceText, emailUrl, smsUrl, whatsappUrl } from "../lib/invoice";

type DraftLine = {
  productId?: string;
  productName?: string;
  size: string;
  qty: number;
  unitPrice: number;
  discountType: "fixed" | "percentage";
  discountValue: number;
};

type Preset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "last_year"
  | "custom";

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This week" },
  { key: "last_week", label: "Last week" },
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "this_year", label: "This year" },
  { key: "last_year", label: "Last year" },
  { key: "custom", label: "Custom" },
];

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const addDays = (date: Date, days: number) => {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
};

const startOfWeek = (date: Date) => {
  const copy = new Date(date);
  const day = (copy.getDay() + 6) % 7; // Monday = 0
  copy.setDate(copy.getDate() - day);
  return copy;
};

function rangeFor(preset: Preset, customFrom: string, customTo: string) {
  const today = new Date();
  switch (preset) {
    case "today":
      return { from: iso(today), to: iso(today) };
    case "yesterday": {
      const d = addDays(today, -1);
      return { from: iso(d), to: iso(d) };
    }
    case "this_week":
      return { from: iso(startOfWeek(today)), to: iso(today) };
    case "last_week": {
      const monday = startOfWeek(today);
      return { from: iso(addDays(monday, -7)), to: iso(addDays(monday, -1)) };
    }
    case "this_month": {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: iso(first), to: iso(today) };
    }
    case "last_month": {
      const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const last = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: iso(first), to: iso(last) };
    }
    case "this_year":
      return { from: iso(new Date(today.getFullYear(), 0, 1)), to: iso(today) };
    case "last_year":
      return {
        from: iso(new Date(today.getFullYear() - 1, 0, 1)),
        to: iso(new Date(today.getFullYear() - 1, 11, 31)),
      };
    case "custom":
    default:
      return { from: customFrom || iso(today), to: customTo || iso(today) };
  }
}

export function SalesView({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 25;
  const today = iso(new Date());
  const [preset, setPreset] = useState<Preset>("today");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [page, setPage] = useState(1);

  const { from, to } = rangeFor(preset, customFrom, customTo);

  useEffect(() => {
    setPage(1);
  }, [preset, customFrom, customTo]);

  const { data, isLoading } = usePosSales(shopId, from, to, page, PAGE_SIZE);
  const { data: shops } = useShops();
  const shopName = shops?.find((shop) => shop.id === shopId)?.name ?? "ShopKid";
  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalValue = data?.totalValue ?? 0;
  const pageTotal = rows.reduce((sum, sale) => sum + sale.total, 0);
  const pageItems = rows.reduce((sum, sale) => sum + sale.itemsCount, 0);

  const updateSale = useUpdatePosSale();
  const [editingSale, setEditingSale] = useState<PosSale | null>(null);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [draftDate, setDraftDate] = useState("");
  const [draftNote, setDraftNote] = useState("");
  const [draftDiscountType, setDraftDiscountType] = useState<"fixed" | "percentage">(
    "fixed",
  );
  const [draftDiscountValue, setDraftDiscountValue] = useState(0);
  const [editError, setEditError] = useState("");

  const openEditor = (sale: PosSale) => {
    setEditingSale(sale);
    setDraftLines(
      sale.lines.map((line) => ({
        productId: line.productId ?? undefined,
        productName: line.productId ? undefined : line.productName,
        size: line.size,
        qty: line.qty,
        unitPrice: line.unitPrice,
        discountType: line.discountType,
        discountValue: line.discountValue,
      })),
    );
    setDraftDate(sale.saleDate ?? sale.createdAt.slice(0, 10));
    setDraftNote(sale.note ?? "");
    setDraftDiscountType(sale.discountType);
    setDraftDiscountValue(sale.discountValue);
    setEditError("");
  };

  const patchDraftLine = (index: number, patch: Partial<DraftLine>) => {
    setDraftLines((current) =>
      current.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
  };

  const saveEdit = () => {
    if (!editingSale) return;
    if (!draftLines.length) {
      setEditError("An invoice needs at least one line item");
      return;
    }
    updateSale.mutate(
      {
        saleId: editingSale.id,
        customerId: editingSale.customerId ?? undefined,
        paymentMethod: editingSale.paymentMethod,
        discountType: draftDiscountType,
        discountValue: draftDiscountValue,
        taxPercent: 5,
        saleDate: draftDate,
        note: draftNote,
        payments: [],
        items: draftLines.map((line) => ({
          productId: line.productId,
          productName: line.productName,
          size: line.size,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discountType: line.discountType,
          discountValue: line.discountValue,
          allowOversell: true,
        })),
      },
      {
        onSuccess: () => {
          setEditingSale(null);
          setEditError("");
        },
        onError: (error) => setEditError(error.message),
      },
    );
  };

  return (
    <div className="orders-view">
      <div className="stat-row sales-summary">
        <div className="stat">
          <p className="muted small">Total sales value</p>
          <p className="stat-value">{formatINR(totalValue)}</p>
        </div>
        <div className="stat">
          <p className="muted small">Orders</p>
          <p className="stat-value">{total}</p>
        </div>
        <div className="stat">
          <p className="muted small">Period</p>
          <p className="stat-value">
            {from} → {to}
          </p>
        </div>
      </div>

      <div className="filter-row">
        <div className="preset-chips">
          {PRESETS.map((item) => (
            <button
              key={item.key}
              className={`preset-chip ${preset === item.key ? "active" : ""}`}
              onClick={() => setPreset(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="custom-range">
            <input
              type="date"
              className="date-input"
              value={customFrom}
              max={customTo}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <span className="muted tiny">to</span>
            <input
              type="date"
              className="date-input"
              value={customTo}
              min={customFrom}
              onChange={(e) => setCustomTo(e.target.value)}
            />
          </div>
        )}
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Sales orders</h2>
          <span className="muted tiny">
            {from} → {to} · {total} order(s)
          </span>
        </div>

        {isLoading ? (
          <p className="muted pad">Loading orders…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th className="right">Total</th>
                  <th>Share</th>
                  <th>Edit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((sale) => (
                  <tr key={sale.id}>
                    <td className="strong">{sale.reference}</td>
                    <td className="muted">
                      {sale.saleDate
                        ? new Date(`${sale.saleDate}T00:00:00`).toLocaleDateString(
                            "en-IN",
                            { dateStyle: "medium" },
                          )
                        : new Date(sale.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                    </td>
                    <td>{sale.customerName ?? "Walk-in"}</td>
                    <td>{sale.itemsCount}</td>
                    <td>{sale.paymentMethod}</td>
                    <td className="strong right">{formatINR(sale.total)}</td>
                    <td>
                      <div className="share-links compact">
                        <a
                          href={whatsappUrl(buildInvoiceText(sale, shopName))}
                          target="_blank"
                          rel="noreferrer"
                        >
                          WhatsApp
                        </a>
                        <a
                          href={emailUrl(
                            buildInvoiceText(sale, shopName),
                            `Invoice ${sale.reference}`,
                          )}
                        >
                          Email
                        </a>
                        <a href={smsUrl(buildInvoiceText(sale, shopName))}>SMS</a>
                      </div>
                    </td>
                    <td>
                      <button className="btn tiny" onClick={() => openEditor(sale)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={8} className="muted center pad">
                      No sales in this period.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="summary-row">
                  <td colSpan={3}>
                    Page total · {rows.length} order(s)
                  </td>
                  <td>{pageItems}</td>
                  <td />
                  <td className="right strong">{formatINR(pageTotal)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <div className="pager">
          <span className="muted tiny">
            {total
              ? `${(data?.offset ?? 0) + 1}–${Math.min((data?.offset ?? 0) + PAGE_SIZE, total)} of ${total}`
              : "0"}{" "}
            orders
          </span>
          <div className="pager-buttons">
            <button className="btn tiny" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Prev
            </button>
            <span className="muted tiny">Page {page}</span>
            <button
              className="btn tiny"
              disabled={page * PAGE_SIZE >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {editingSale && (
        <div className="modal-backdrop" onClick={() => setEditingSale(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>Edit {editingSale.reference}</h2>
              <button className="link" onClick={() => setEditingSale(null)}>
                ✕
              </button>
            </div>

            <div className="modal-grid">
              <label>
                <span>Invoice date</span>
                <input
                  type="date"
                  value={draftDate}
                  max={today}
                  onChange={(e) => setDraftDate(e.target.value || today)}
                />
              </label>
              <label>
                <span>Order discount</span>
                <div className="inline-fields">
                  <select
                    value={draftDiscountType}
                    onChange={(e) =>
                      setDraftDiscountType(
                        e.target.value === "percentage" ? "percentage" : "fixed",
                      )
                    }
                  >
                    <option value="fixed">₹</option>
                    <option value="percentage">%</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={draftDiscountValue}
                    onChange={(e) =>
                      setDraftDiscountValue(Number(e.target.value) || 0)
                    }
                  />
                </div>
              </label>
            </div>

            <div className="modal-lines">
              {draftLines.map((line, index) => (
                <div className="modal-line" key={index}>
                  <div className="modal-line-name">
                    <strong>{line.productName ?? `Product #${line.productId}`}</strong>
                    <span className="muted tiny">{line.size}</span>
                  </div>
                  <label>
                    <span>Qty</span>
                    <input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) =>
                        patchDraftLine(index, { qty: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                  </label>
                  <label>
                    <span>Price</span>
                    <input
                      type="number"
                      min={0}
                      value={line.unitPrice}
                      onChange={(e) =>
                        patchDraftLine(index, { unitPrice: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label>
                    <span>Disc.</span>
                    <div className="inline-fields">
                      <select
                        value={line.discountType}
                        onChange={(e) =>
                          patchDraftLine(index, {
                            discountType:
                              e.target.value === "percentage" ? "percentage" : "fixed",
                          })
                        }
                      >
                        <option value="fixed">₹</option>
                        <option value="percentage">%</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={line.discountValue}
                        onChange={(e) =>
                          patchDraftLine(index, {
                            discountValue: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </label>
                  <button
                    className="link danger"
                    type="button"
                    onClick={() =>
                      setDraftLines((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <label className="modal-note">
              <span>Note (not on invoice)</span>
              <textarea
                rows={2}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
              />
            </label>

            {editError && <p className="notice error">{editError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={saveEdit}
                disabled={updateSale.isPending}
              >
                {updateSale.isPending ? "Saving…" : "Save changes"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => setEditingSale(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

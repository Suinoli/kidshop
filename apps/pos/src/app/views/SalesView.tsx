import { useEffect, useState } from "react";
import {
  resolveMediaUrl,
  useDeletePosSale,
  useImportSales,
  usePosSales,
  usePosSettings,
  useShops,
  useUpdateGoogleReview,
  useUpdatePosSale,
} from "@shopkid/api";
import type { ImportReport } from "@shopkid/api";
import type { PosSale } from "@shopkid/schemas";
import { formatINR, formatINRExact } from "@shopkid/state";
import { invoiceWhatsAppUrl } from "../lib/invoice";
import { downloadInvoicePdf, shareInvoicePdf } from "../lib/invoicePdf";
import { ReturnModal } from "./ReturnModal";
import { ReturnsPanel } from "./ReturnsPanel";
import { TeamPerformance } from "./TeamPerformance";

type DraftLine = {
  productId?: string;
  productName?: string;
  size: string;
  qty: number;
  unitPrice: number;
  taxPercent: number;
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

function formatSaleDate(sale: PosSale) {
  if (sale.saleDate) {
    return new Date(`${sale.saleDate}T00:00:00`).toLocaleDateString("en-IN", {
      dateStyle: "medium",
    });
  }
  return new Date(sale.createdAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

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
  const [statusFilter, setStatusFilter] = useState<"completed" | "draft">("completed");
  const [actionError, setActionError] = useState("");
  const [returningSale, setReturningSale] = useState<PosSale | null>(null);
  const [returnNotice, setReturnNotice] = useState("");
  const [pdfNotice, setPdfNotice] = useState("");

  const { from, to } = rangeFor(preset, customFrom, customTo);

  useEffect(() => {
    setPage(1);
  }, [preset, customFrom, customTo, statusFilter]);

  const { data, isLoading } = usePosSales(
    shopId,
    from,
    to,
    page,
    PAGE_SIZE,
    statusFilter,
  );
  const { data: shops } = useShops();
  const { data: posSettings } = usePosSettings(shopId);
  const shop = shops?.find((item) => item.id === shopId);
  const shopName = shop?.name ?? "ShopKid";
  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalValue = data?.totalValue ?? 0;
  const pageTotal = rows.reduce((sum, sale) => sum + sale.total, 0);
  const pageItems = rows.reduce((sum, sale) => sum + sale.itemsCount, 0);

  const updateSale = useUpdatePosSale();
  const deleteSale = useDeletePosSale();
  const updateGoogleReview = useUpdateGoogleReview();
  const invoicePolicy = {
    returnPolicyMessage: posSettings?.returnPolicyMessage,
    exchangeDays: posSettings?.exchangeDays,
  };

  const handleDeleteDraft = (sale: PosSale): boolean => {
    setActionError("");
    if (
      !window.confirm(
        `Delete draft ${sale.reference}? This cannot be undone.`,
      )
    ) {
      return false;
    }
    deleteSale.mutate(
      { saleId: sale.id, shopId },
      { onError: (error) => setActionError(error.message) },
    );
    return true;
  };

  const toggleGoogleReview = (sale: PosSale) => {
    setActionError("");
    const next = sale.googleReviewStatus === "done" ? "pending" : "done";
    updateGoogleReview.mutate(
      { shopId, saleId: Number(sale.id), status: next },
      { onError: (error) => setActionError(error.message) },
    );
  };
  const [editingSale, setEditingSale] = useState<PosSale | null>(null);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [draftDate, setDraftDate] = useState("");
  const [draftNote, setDraftNote] = useState("");
  const [draftDiscountType, setDraftDiscountType] = useState<"fixed" | "percentage">(
    "percentage",
  );
  const [draftDiscountValue, setDraftDiscountValue] = useState(0);
  const [editError, setEditError] = useState("");
  const [viewingSale, setViewingSale] = useState<PosSale | null>(null);
  const [showSalesImport, setShowSalesImport] = useState(false);
  const [salesImportFile, setSalesImportFile] = useState<File | null>(null);
  const [itemsImportFile, setItemsImportFile] = useState<File | null>(null);
  const [salesImportDryRun, setSalesImportDryRun] = useState(false);
  const [salesImportReport, setSalesImportReport] = useState<ImportReport | null>(null);
  const [salesImportError, setSalesImportError] = useState("");
  const importSales = useImportSales();

  const handleSharePdf = async (sale: PosSale) => {
    setActionError("");
    setPdfNotice("");
    try {
      const result = await shareInvoicePdf(sale, shop, invoicePolicy);
      if (result === "downloaded") {
        setPdfNotice(
          `Invoice ${sale.reference} PDF downloaded — attach it to share.`,
        );
      }
    } catch (error) {
      setActionError((error as Error).message);
    }
  };

  const handleDownloadPdf = async (sale: PosSale) => {
    setActionError("");
    setPdfNotice("");
    try {
      await downloadInvoicePdf(sale, shop, invoicePolicy);
      setPdfNotice(`Invoice ${sale.reference} PDF downloaded.`);
    } catch (error) {
      setActionError((error as Error).message);
    }
  };

  const printInvoice = () => {
    const cleanup = () => {
      document.body.classList.remove("printing-invoice");
      window.removeEventListener("afterprint", cleanup);
    };
    document.body.classList.add("printing-invoice");
    window.addEventListener("afterprint", cleanup);
    window.print();
    // Fallback for browsers that do not fire `afterprint`.
    window.setTimeout(cleanup, 1000);
  };

  const openEditor = (sale: PosSale) => {
    setEditingSale(sale);
    setDraftLines(
      sale.lines.map((line) => ({
        productId: line.productId ?? undefined,
        productName: line.productName,
        size: line.size,
        qty: line.qty,
        unitPrice: line.unitPrice,
        taxPercent: line.taxPercent ?? 0,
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
        status: editingSale.status === "draft" ? "draft" : "completed",
        discountType: draftDiscountType,
        discountValue: draftDiscountValue,
        taxPercent: 0,
        saleDate: draftDate,
        note: draftNote,
        payments: [],
        items: draftLines.map((line) => ({
          productId: line.productId,
          productName: line.productName,
          size: line.size,
          qty: line.qty,
          unitPrice: line.unitPrice,
          taxPercent: line.taxPercent,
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

  const completeDraft = (sale: PosSale) => {
    setActionError("");
    updateSale.mutate(
      {
        saleId: sale.id,
        customerId: sale.customerId ?? undefined,
        salesEmployeeId: sale.salesEmployeeId ?? undefined,
        status: "completed",
        paymentMethod: sale.paymentMethod,
        discountType: sale.discountType,
        discountValue: sale.discountValue,
        taxPercent: 0,
        saleDate: sale.saleDate ?? sale.createdAt.slice(0, 10),
        note: sale.note ?? "",
        payments: [],
        items: sale.lines.map((line) => ({
          productId: line.productId ?? undefined,
          productName: line.productId ? undefined : line.productName,
          size: line.size,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discountType: line.discountType,
          discountValue: line.discountValue,
          allowOversell: true,
        })),
      },
      {
        onSuccess: () => setStatusFilter("completed"),
        onError: (error) => setActionError(error.message),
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
          <button
            className={`preset-chip ${statusFilter === "completed" ? "active" : ""}`}
            onClick={() => setStatusFilter("completed")}
          >
            Completed
          </button>
          <button
            className={`preset-chip ${statusFilter === "draft" ? "active" : ""}`}
            onClick={() => setStatusFilter("draft")}
          >
            Drafts
          </button>
          <span className="filter-divider" />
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

      {actionError && <p className="notice error">{actionError}</p>}
      {returnNotice && <p className="notice success">{returnNotice}</p>}
      {pdfNotice && <p className="notice success">{pdfNotice}</p>}

      <section className="panel">
        <div className="panel-head">
          <h2>{statusFilter === "draft" ? "Draft bills" : "Sales orders"}</h2>
          <div className="row-actions">
            <span className="muted tiny">
              {from} → {to} · {total} order(s)
            </span>
            <button
              className="btn tiny"
              type="button"
              onClick={() => {
                setSalesImportError("");
                setSalesImportReport(null);
                setShowSalesImport(true);
              }}
            >
              Import historical sales
            </button>
          </div>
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
                  <th>Google review</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th className="right">Total</th>
                  <th>Share</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((sale) => (
                  <tr key={sale.id}>
                    <td className="strong">
                      {sale.reference}
                      {sale.status === "draft" && (
                        <span className="badge draft"> Draft</span>
                      )}
                    </td>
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
                    <td>
                      {sale.status === "completed" && sale.customerId ? (
                        <div className="row-actions compact">
                          <span
                            className={`badge ${
                              sale.googleReviewStatus === "done"
                                ? "mint"
                                : sale.googleReviewStatus === "requested"
                                  ? "draft"
                                  : sale.googleReviewStatus === "skipped"
                                    ? "draft"
                                    : "danger"
                            }`}
                          >
                            {sale.googleReviewStatus === "done"
                              ? "Done"
                              : sale.googleReviewStatus === "requested"
                                ? "Requested"
                                : sale.googleReviewStatus === "skipped"
                                  ? "Skipped"
                                  : "Pending"}
                          </span>
                          <button
                            className="btn tiny"
                            type="button"
                            disabled={updateGoogleReview.isPending}
                            onClick={() => toggleGoogleReview(sale)}
                          >
                            {sale.googleReviewStatus === "done" ? "Undo" : "Mark done"}
                          </button>
                        </div>
                      ) : (
                        <span className="muted tiny">—</span>
                      )}
                    </td>
                    <td>{sale.itemsCount}</td>
                    <td>{sale.paymentMethod}</td>
                    <td className="strong right">{formatINR(sale.total)}</td>
                    <td>
                      <div className="row-actions compact">
                        <button
                          className="btn tiny"
                          type="button"
                          onClick={() => void handleSharePdf(sale)}
                        >
                          Share PDF
                        </button>
                        <button
                          className="btn tiny"
                          type="button"
                          onClick={() => void handleDownloadPdf(sale)}
                        >
                          Download
                        </button>
                        {invoiceWhatsAppUrl(sale, shopName) && (
                          <a
                            className="btn tiny"
                            href={invoiceWhatsAppUrl(sale, shopName) ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                          >
                            WhatsApp
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="row-actions compact">
                        {sale.status === "draft" && (
                          <>
                            <button
                              className="btn tiny primary"
                              disabled={updateSale.isPending}
                              onClick={() => completeDraft(sale)}
                            >
                              Complete
                            </button>
                            <button
                              className="btn tiny danger"
                              type="button"
                              disabled={deleteSale.isPending}
                              onClick={() => handleDeleteDraft(sale)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                        <button className="btn tiny" onClick={() => openEditor(sale)}>
                          Edit
                        </button>
                        <button className="btn tiny" onClick={() => setViewingSale(sale)}>
                          View
                        </button>
                        {sale.status !== "draft" &&
                          sale.lines.some(
                            (line) => line.qty > (line.returnedQty ?? 0),
                          ) && (
                            <button
                              className="btn tiny"
                              onClick={() => setReturningSale(sale)}
                            >
                              Return
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={9} className="muted center pad">
                      No sales in this period.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="summary-row">
                  <td colSpan={4}>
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

      <TeamPerformance shopId={shopId} />
      <ReturnsPanel shopId={shopId} />

      {showSalesImport && (
        <div className="modal-backdrop" onClick={() => setShowSalesImport(false)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Import historical sales</h2>
              <button className="link" onClick={() => setShowSalesImport(false)}>
                ✕
              </button>
            </div>
            <p className="muted tiny">
              Upload your sales CSV and sale-items CSV. Matching customers are
              created automatically and items are linked by SKU when possible.
              Re-uploading the same files skips existing sales.
            </p>
            <div className="modal-grid">
              <label>
                Sales CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    setSalesImportFile(event.target.files?.[0] ?? null);
                    setSalesImportReport(null);
                  }}
                />
              </label>
              <label>
                Sale items CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    setItemsImportFile(event.target.files?.[0] ?? null);
                    setSalesImportReport(null);
                  }}
                />
              </label>
            </div>
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={salesImportDryRun}
                onChange={(event) => setSalesImportDryRun(event.target.checked)}
              />
              Dry run (validate without saving)
            </label>
            {salesImportError && <p className="notice error">{salesImportError}</p>}
            {salesImportReport && (
              <div className="notice success">
                <p>
                  {salesImportReport.dry_run ? "Dry run complete" : "Import complete"}:
                  {" "}
                  {salesImportReport.created} sale(s) created, {" "}
                  {salesImportReport.skipped} skipped, {" "}
                  {salesImportReport.details.lines_created ?? 0} line item(s), {" "}
                  {salesImportReport.details.customers_created ?? 0} new customer(s).
                </p>
                {salesImportReport.errors.length > 0 && (
                  <p className="muted tiny">
                    {salesImportReport.errors.length} row issue(s) — first:{" "}
                    {salesImportReport.errors[0].message}
                  </p>
                )}
              </div>
            )}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                disabled={
                  !salesImportFile || !itemsImportFile || importSales.isPending
                }
                onClick={() => {
                  setSalesImportError("");
                  setSalesImportReport(null);
                  if (!salesImportFile || !itemsImportFile) {
                    setSalesImportError("Choose both CSV files first");
                    return;
                  }
                  importSales.mutate(
                    {
                      shopId,
                      salesFile: salesImportFile,
                      itemsFile: itemsImportFile,
                      dryRun: salesImportDryRun,
                    },
                    {
                      onSuccess: (report) => setSalesImportReport(report),
                      onError: (error) => setSalesImportError(error.message),
                    },
                  );
                }}
              >
                {importSales.isPending
                  ? "Importing…"
                  : salesImportDryRun
                    ? "Validate files"
                    : "Import sales"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => setShowSalesImport(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {returningSale && (
        <ReturnModal
          sale={returningSale}
          shopId={shopId}
          allowCashRefund={posSettings?.allowCashRefund ?? false}
          onClose={() => setReturningSale(null)}
          onSuccess={(record) => {
            setReturningSale(null);
            setReturnNotice(
              `Return ${record.reference} saved` +
                (record.creditNoteReference
                  ? ` · Credit note ${record.creditNoteReference}`
                  : "") +
                (record.refundAmount > 0
                  ? ` · Refund ${formatINRExact(record.refundAmount)}`
                  : ""),
            );
          }}
        />
      )}

      {viewingSale && (
        <div className="modal-backdrop" onClick={() => setViewingSale(null)}>
          <div
            className="modal-card invoice-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Invoice {viewingSale.reference}</h2>
              <div className="row-actions compact">
                <button
                  className="btn tiny primary"
                  type="button"
                  onClick={() => void handleSharePdf(viewingSale)}
                >
                  Share PDF
                </button>
                <button
                  className="btn tiny"
                  type="button"
                  onClick={() => void handleDownloadPdf(viewingSale)}
                >
                  Download PDF
                </button>
                {invoiceWhatsAppUrl(viewingSale, shopName) && (
                  <a
                    className="btn tiny"
                    href={invoiceWhatsAppUrl(viewingSale, shopName) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                )}
                <button className="btn tiny" onClick={printInvoice}>
                  Print
                </button>
                <button className="link" onClick={() => setViewingSale(null)}>
                  ✕
                </button>
              </div>
            </div>

            {(() => {
              const sale = viewingSale;
              const gross = sale.lines.reduce(
                (sum, line) => sum + line.unitPrice * line.qty,
                0,
              );
              const lineDiscount = sale.lines.reduce(
                (sum, line) => sum + line.discount,
                0,
              );
              const discountLabel =
                sale.discountType === "percentage"
                  ? `Discount (${sale.discountValue}%)`
                  : "Discount";
              const taxRates = Array.from(
                new Set(sale.lines.map((line) => line.taxPercent ?? 0)),
              );
              const taxLabel =
                taxRates.length === 1 && taxRates[0] > 0
                  ? `GST (${taxRates[0]}%)`
                  : "GST";
              const payments = sale.payments.length
                ? sale.payments
                : [{ method: sale.paymentMethod, amount: sale.total }];

              return (
                <>
                  <div className="invoice-paper">
                    <div className="invoice-brand">
                      <div className="invoice-brand-left">
                        {shop?.logoUrl && (
                          <img
                            className="invoice-logo"
                            src={resolveMediaUrl(shop.logoUrl) ?? undefined}
                            alt={`${shopName} logo`}
                          />
                        )}
                        <div>
                          <p className="invoice-shop">{shopName}</p>
                          {shop?.address && (
                            <p className="invoice-shop-meta">{shop.address}</p>
                          )}
                          {shop?.gstin && (
                            <p className="invoice-gstin">GSTIN: {shop.gstin}</p>
                          )}
                          <p className="muted tiny">Retail invoice</p>
                        </div>
                      </div>
                      <div className="invoice-meta">
                        <p className="strong">{sale.reference}</p>
                        <p className="muted tiny">{formatSaleDate(sale)}</p>
                      </div>
                    </div>

                    <div className="invoice-parties">
                      <div>
                        <span className="muted tiny">Billed to</span>
                        <p className="strong">
                          {sale.customerName ?? "Walk-in customer"}
                        </p>
                      </div>
                      <div>
                        <span className="muted tiny">Payment</span>
                        <p className="strong">{sale.paymentMethod}</p>
                      </div>
                    </div>

                    <table className="invoice-lines">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th className="right">Qty</th>
                          <th className="right">Price</th>
                          <th className="right">Disc.</th>
                          <th className="right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sale.lines.map((line) => (
                          <tr key={line.id}>
                            <td>
                              <strong>{line.productName}</strong>
                              <span className="muted tiny"> · {line.size}</span>
                            </td>
                            <td className="right">{line.qty}</td>
                            <td className="right">{formatINRExact(line.unitPrice)}</td>
                            <td className="right">
                              {line.discount > 0
                                ? `− ${formatINRExact(line.discount)}`
                                : "—"}
                            </td>
                            <td className="right strong">
                              {formatINRExact(line.lineTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="invoice-totals">
                      <div>
                        <span>Gross</span>
                        <span>{formatINRExact(gross)}</span>
                      </div>
                      {lineDiscount > 0 && (
                        <div>
                          <span>Item discounts</span>
                          <span>− {formatINRExact(lineDiscount)}</span>
                        </div>
                      )}
                      <div>
                        <span>Subtotal</span>
                        <span>{formatINRExact(sale.subtotal)}</span>
                      </div>
                      {sale.tagDiscount > 0 && (
                        <div>
                          <span>
                            Tag offers
                            {sale.tagDiscounts.length > 0
                              ? ` (${sale.tagDiscounts.map((offer) => offer.tagName).join(", ")})`
                              : ""}
                          </span>
                          <span>− {formatINRExact(sale.tagDiscount)}</span>
                        </div>
                      )}
                      {sale.discount > 0 && (
                        <div>
                          <span>{discountLabel}</span>
                          <span>− {formatINRExact(sale.discount)}</span>
                        </div>
                      )}
                      <div>
                        <span>{taxLabel}</span>
                        <span>{formatINRExact(sale.tax)}</span>
                      </div>
                      <div className="invoice-total-row">
                        <span>Total</span>
                        <span>{formatINRExact(sale.total)}</span>
                      </div>
                    </div>

                    <div className="invoice-payments">
                      <span className="muted tiny">Paid via</span>
                      {payments.map((payment, index) => (
                        <span className="badge" key={`${payment.method}-${index}`}>
                          {payment.method} {formatINRExact(payment.amount)}
                        </span>
                      ))}
                    </div>

                    <p className="invoice-foot muted tiny">
                      Thank you for shopping with {shopName}.
                    </p>
                  </div>

                  <div className="invoice-details">
                    <div>
                      <span className="muted tiny">Reference</span>
                      <p className="strong">{sale.reference}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Date</span>
                      <p>{formatSaleDate(sale)}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Customer</span>
                      <p>{sale.customerName ?? "Walk-in"}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Items</span>
                      <p>{sale.itemsCount}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Payment method</span>
                      <p>{sale.paymentMethod}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Status</span>
                      <p>{sale.status === "draft" ? "Draft" : "Completed"}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Billed by</span>
                      <p>{sale.soldByName ?? "—"}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Sales person</span>
                      <p>{sale.salesPersonName ?? sale.soldByName ?? "—"}</p>
                    </div>
                    <div>
                      <span className="muted tiny">Total</span>
                      <p className="strong">{formatINRExact(sale.total)}</p>
                    </div>
                    {sale.note && (
                      <div className="full">
                        <span className="muted tiny">
                          Internal note (not on invoice)
                        </span>
                        <p>{sale.note}</p>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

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
                    <span>Tax %</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={line.taxPercent}
                      onChange={(e) =>
                        patchDraftLine(index, {
                          taxPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        })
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
              {editingSale.status === "draft" && (
                <button
                  className="btn danger"
                  type="button"
                  disabled={deleteSale.isPending}
                  onClick={() => {
                    if (handleDeleteDraft(editingSale)) setEditingSale(null);
                  }}
                >
                  Delete draft
                </button>
              )}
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

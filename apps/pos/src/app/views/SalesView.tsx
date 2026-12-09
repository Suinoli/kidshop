import { useEffect, useState } from "react";
import { usePosSales, useShops } from "@shopkid/api";
import { formatINR } from "@shopkid/state";
import { buildInvoiceText, emailUrl, smsUrl, whatsappUrl } from "../lib/invoice";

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

  return (
    <div className="orders-view">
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
                </tr>
              </thead>
              <tbody>
                {rows.map((sale) => (
                  <tr key={sale.id}>
                    <td className="strong">{sale.reference}</td>
                    <td className="muted">
                      {new Date(sale.createdAt).toLocaleString("en-IN", {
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
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="muted center pad">
                      No sales in this period.
                    </td>
                  </tr>
                )}
              </tbody>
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
    </div>
  );
}

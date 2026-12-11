import { useEffect, useMemo, useState } from "react";
import {
  useAdjustStock,
  useBackfillInventory,
  useInventoryLedger,
  useInventoryStock,
  useLowStock,
  useReceiveStock,
  useSellerMe,
} from "@shopkid/api";

const EVENT_LABEL: Record<string, string> = {
  opening: "Opening",
  receipt: "Received",
  sale: "Sale",
  reservation: "Reserved",
  release: "Released",
  adjustment: "Adjusted",
  transfer: "Transfer",
  damage: "Damaged",
  return: "Return",
};

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function InventoryView({ canManage }: { canManage: boolean }) {
  const { data: me } = useSellerMe();
  const locations = me?.locations ?? [];
  const [locationId, setLocationId] = useState<number | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<number | null>(null);
  const [qty, setQty] = useState("1");
  const [newOnHand, setNewOnHand] = useState("0");
  const [reason, setReason] = useState("");
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (locationId == null && locations.length > 0) {
      setLocationId(Number(locations[0].id));
    }
  }, [locations, locationId]);

  const { data: stock, isLoading } = useInventoryStock(locationId);
  const { data: lowStock } = useLowStock(locationId);
  const { data: ledger } = useInventoryLedger(locationId, selectedVariant ?? undefined);
  const receive = useReceiveStock();
  const adjust = useAdjustStock();
  const backfill = useBackfillInventory();

  const selectedRow = useMemo(
    () => (stock ?? []).find((row) => row.variantId === selectedVariant),
    [stock, selectedVariant],
  );

  const totals = useMemo(() => {
    const rows = stock ?? [];
    return {
      variants: rows.length,
      available: rows.reduce((sum, r) => sum + r.available, 0),
      reserved: rows.reduce((sum, r) => sum + r.reserved, 0),
      low: lowStock?.length ?? 0,
    };
  }, [stock, lowStock]);

  const submitReceive = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash("");
    setError("");
    if (!selectedRow || locationId == null) return;
    const amount = Number(qty);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a positive quantity.");
      return;
    }
    receive.mutate(
      { variantId: selectedRow.variantId, locationId, qty: amount, reason },
      {
        onSuccess: () => {
          setFlash(`Received ${amount} of ${selectedRow.productName}.`);
          setQty("1");
          setReason("");
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  const submitAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash("");
    setError("");
    if (!selectedRow || locationId == null) return;
    if (!reason.trim()) {
      setError("An adjustment reason is required.");
      return;
    }
    const count = Number(newOnHand);
    if (!Number.isInteger(count) || count < 0) {
      setError("Enter a valid non-negative count.");
      return;
    }
    adjust.mutate(
      { variantId: selectedRow.variantId, locationId, newOnHand: count, reason: reason.trim() },
      {
        onSuccess: () => {
          setFlash(`Set ${selectedRow.productName} on-hand to ${count}.`);
          setReason("");
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Inventory</h1>
          <p className="muted small">
            {canManage ? "Receive, adjust and audit stock." : "Read-only — ask your store admin to change stock."}
          </p>
        </div>
        <label className="field field-inline">
          <span>Location</span>
          <select
            value={locationId ?? ""}
            onChange={(e) => {
              setLocationId(Number(e.target.value));
              setSelectedVariant(null);
            }}
          >
            {locations.map((loc) => (
              <option key={loc.id} value={Number(loc.id)}>
                {loc.name} · {loc.city}
              </option>
            ))}
          </select>
        </label>
      </header>

      {flash && <p className="notice success">{flash}</p>}
      {error && <p className="notice error">{error}</p>}

      {locations.length === 0 && (
        <p className="notice error">Add a location in Onboarding before managing inventory.</p>
      )}

      {canManage && locationId != null && (
        <div className="toolbar pad">
          <button
            className="btn tiny"
            type="button"
            disabled={backfill.isPending}
            onClick={() => {
              setFlash("");
              setError("");
              backfill.mutate(locationId, {
                onSuccess: (n) => setFlash(`${n} stock level(s) initialised from the catalog.`),
                onError: (err) => setError(err.message),
              });
            }}
          >
            {backfill.isPending ? "Backfilling…" : "Backfill stock from catalog"}
          </button>
          <span className="muted tiny">Creates opening stock levels for products not yet tracked.</span>
        </div>
      )}

      <div className="stat-row">
        <div className="stat">
          <p className="muted small">Variants tracked</p>
          <p className="stat-value">{totals.variants}</p>
        </div>
        <div className="stat">
          <p className="muted small">Available units</p>
          <p className="stat-value">{totals.available}</p>
        </div>
        <div className="stat">
          <p className="muted small">Reserved units</p>
          <p className="stat-value">{totals.reserved}</p>
        </div>
        <div className="stat">
          <p className="muted small">Low stock</p>
          <p className="stat-value">{totals.low}</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Stock levels</h2>
          <span className="muted tiny">{stock?.length ?? 0} rows</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Size</th>
                <th>SKU</th>
                <th>On hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(stock ?? []).map((row) => (
                <tr
                  key={row.variantId}
                  className={row.variantId === selectedVariant ? "row-selected" : ""}
                  onClick={() => setSelectedVariant(row.variantId)}
                  style={{ cursor: "pointer" }}
                >
                  <td className="strong">{row.productName}</td>
                  <td>{row.size}</td>
                  <td className="muted tiny">{row.sku ?? "—"}</td>
                  <td>{row.onHand}</td>
                  <td>{row.reserved}</td>
                  <td>{row.available}</td>
                  <td>
                    <span className={`status status-${row.lowStock ? "disabled" : "active"}`}>
                      {row.lowStock ? "low" : "ok"}
                    </span>
                  </td>
                </tr>
              ))}
              {isLoading && (
                <tr>
                  <td colSpan={7} className="muted pad">Loading…</td>
                </tr>
              )}
              {!isLoading && (stock?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="muted pad">
                    No stock tracked at this location yet. Use “Receive” to add stock, or run a backfill.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && selectedRow && locationId != null && (
        <section className="panel">
          <div className="panel-head">
            <h2>Adjust · {selectedRow.productName} ({selectedRow.size})</h2>
            <span className="muted tiny">On hand: {selectedRow.onHand}</span>
          </div>
          <div className="inv-forms pad">
            <form className="employee-form" onSubmit={submitReceive}>
              <p className="strong">Receive stock</p>
              <label className="field">
                <span>Quantity</span>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Note (optional)</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <button className="btn primary" type="submit" disabled={receive.isPending}>
                {receive.isPending ? "Receiving…" : "Receive"}
              </button>
            </form>

            <form className="employee-form" onSubmit={submitAdjust}>
              <p className="strong">Stock count / adjust</p>
              <label className="field">
                <span>New on-hand</span>
                <input
                  type="number"
                  min={0}
                  value={newOnHand}
                  onChange={(e) => setNewOnHand(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Reason (required)</span>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. cycle count"
                  required
                />
              </label>
              <button className="btn primary" type="submit" disabled={adjust.isPending}>
                {adjust.isPending ? "Saving…" : "Set on-hand"}
              </button>
            </form>
          </div>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>{selectedRow ? `Ledger · ${selectedRow.productName} (${selectedRow.size})` : "Recent activity"}</h2>
          <span className="muted tiny">{ledger?.length ?? 0} events</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Qty</th>
                <th>On hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Reason</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {(ledger ?? []).map((entry) => (
                <tr key={entry.id}>
                  <td className="strong">{EVENT_LABEL[entry.eventType] ?? entry.eventType}</td>
                  <td>{entry.qtyDelta !== 0 ? entry.qtyDelta : entry.reservedDelta !== 0 ? `${entry.reservedDelta > 0 ? "+" : ""}${entry.reservedDelta} reserved` : "—"}</td>
                  <td>{entry.onHandAfter}</td>
                  <td>{entry.reservedAfter}</td>
                  <td>{entry.availableAfter}</td>
                  <td className="muted tiny">{entry.reason || "—"}</td>
                  <td className="muted tiny">{fmtDate(entry.createdAt)}</td>
                </tr>
              ))}
              {(ledger?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="muted pad">No ledger entries yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

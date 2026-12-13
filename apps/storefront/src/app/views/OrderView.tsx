import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelStoreOrder, fetchStoreOrder } from "@shopkid/api";
import { formatINR } from "@shopkid/state";
import { navigate } from "../router";

export function OrderView({
  reference,
  searchParams,
}: {
  reference: string;
  searchParams: URLSearchParams;
}) {
  const [phone, setPhone] = useState(searchParams.get("phone") ?? "");
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["store-order", reference, phone],
    queryFn: () => fetchStoreOrder(reference, phone),
    enabled: Boolean(phone.trim()),
  });

  const cancel = useMutation({
    mutationFn: () => cancelStoreOrder(reference, phone),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["store-order", reference, phone] });
    },
  });

  if (!phone.trim()) {
    return (
      <div className="sf-page">
        <div className="sf-panel sf-order-lookup">
          <h1>Find your order</h1>
          <p className="sf-muted">Enter the phone number used at checkout.</p>
          <div className="sf-form-grid">
            <label>
              <span>Phone</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) return <p className="sf-muted sf-pad">Loading order…</p>;
  if (isError || !data) {
    return (
      <p className="sf-notice sf-error">
        Order not found. {(error as Error | undefined)?.message}
      </p>
    );
  }

  return (
    <div className="sf-page sf-order">
      <div className="sf-section-head">
        <div>
          <p className="sf-eyebrow">Order</p>
          <h1>{data.reference}</h1>
          <p className="sf-muted">
            Placed {new Date(data.createdAt).toLocaleString("en-IN")} ·{" "}
            {data.customerName} · {data.phone}
          </p>
        </div>
        <span className={`sf-status ${data.status}`}>{data.status}</span>
      </div>

      <div className="sf-order-grid">
        <div>
          {data.groups.map((group) => (
            <section className="sf-panel sf-order-group" key={group.shop.id}>
              <div className="sf-checkout-group-head">
                <div>
                  <p className="sf-strong">{group.shop.name}</p>
                  <p className="sf-muted small">
                    {group.fulfilment === "pickup" ? "Store pickup" : "Home delivery"}{" "}
                    · {group.status}
                  </p>
                </div>
                <span className="sf-strong">{formatINR(group.total)}</span>
              </div>
              {group.lines.map((line, index) => (
                <div className="sf-checkout-line" key={`${line.productName}-${index}`}>
                  <span>
                    {line.productName} · {line.size} × {line.qty}
                  </span>
                  <span>{formatINR(line.lineTotal)}</span>
                </div>
              ))}
              <div className="sf-checkout-totals">
                <span>Subtotal {formatINR(group.subtotal)}</span>
                {group.discount > 0 && (
                  <span>Discount − {formatINR(group.discount)}</span>
                )}
                <span>Delivery {formatINR(group.deliveryFee)}</span>
                <span>Tax {formatINR(group.tax)}</span>
              </div>
            </section>
          ))}
        </div>

        <aside className="sf-panel sf-checkout-summary">
          <h2>Summary</h2>
          <div>
            <span className="sf-muted">Subtotal</span>
            <span>{formatINR(data.subtotal)}</span>
          </div>
          {data.discount > 0 && (
            <div>
              <span className="sf-muted">
                Discount{data.promotionCode ? ` (${data.promotionCode})` : ""}
              </span>
              <span>− {formatINR(data.discount)}</span>
            </div>
          )}
          <div>
            <span className="sf-muted">Delivery</span>
            <span>{formatINR(data.deliveryFee)}</span>
          </div>
          <div>
            <span className="sf-muted">Tax</span>
            <span>{formatINR(data.tax)}</span>
          </div>
          <div className="sf-total">
            <span>Total</span>
            <span>{formatINR(data.total)}</span>
          </div>
          <div>
            <span className="sf-muted">Payment</span>
            <span>{data.paymentStatus}</span>
          </div>

          <h3>Timeline</h3>
          <ul className="sf-timeline">
            {data.events.map((event, index) => (
              <li key={`${event.event}-${index}`}>
                <strong>{event.event}</strong>
                <span className="sf-muted small">{event.message}</span>
                <span className="sf-muted small">
                  {new Date(event.createdAt).toLocaleString("en-IN")}
                </span>
              </li>
            ))}
          </ul>

          {cancel.isError && (
            <p className="sf-notice sf-error">{(cancel.error as Error).message}</p>
          )}
          {data.status === "created" && (
            <button
              className="sf-btn ghost block"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              {cancel.isPending ? "Cancelling…" : "Cancel order"}
            </button>
          )}
          <button className="sf-btn primary block" onClick={() => navigate("/products")}>
            Continue shopping
          </button>
        </aside>
      </div>
    </div>
  );
}

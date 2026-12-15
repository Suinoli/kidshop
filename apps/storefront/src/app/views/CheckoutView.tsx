import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  fetchStoreQuote,
  placeStoreOrder,
  type StoreCustomerInput,
  type StoreFulfilmentMethod,
} from "@shopkid/api";
import { formatINR } from "@shopkid/state";
import { useStoreCart } from "../cart";
import { navigate } from "../router";

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CheckoutView() {
  const lines = useStoreCart((state) => state.lines);
  const clear = useStoreCart((state) => state.clearCart);

  const shops = [...new Set(lines.map((line) => line.shopId))];
  const [fulfilment, setFulfilment] = useState<Record<string, StoreFulfilmentMethod>>(
    Object.fromEntries(shops.map((shopId) => [shopId, "delivery"])),
  );
  const [customer, setCustomer] = useState<StoreCustomerInput>({
    name: "",
    phone: "",
    email: "",
    addressLine1: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [error, setError] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [idempotencyKey] = useState(newIdempotencyKey);

  const items = lines.map((line) => ({
    productId: line.productId,
    size: line.size,
    qty: line.qty,
  }));
  const groups = shops.map((shopId) => ({
    shopId,
    fulfilment: fulfilment[shopId] ?? "delivery",
  }));

  const quoteQuery = useQuery({
    queryKey: ["store-quote", items, groups, promoCode],
    queryFn: () => fetchStoreQuote(items, groups, promoCode || undefined),
    enabled: items.length > 0,
  });

  const placeOrder = useMutation({
    mutationFn: () =>
      placeStoreOrder({
        items,
        groups,
        customer,
        idempotencyKey,
        promoCode: promoCode || undefined,
      }),
    onSuccess: (order) => {
      clear();
      navigate(`/order/${order.reference}?phone=${encodeURIComponent(order.phone)}`);
    },
    onError: (err) => setError((err as Error).message),
  });

  if (!lines.length) {
    return (
      <div className="sf-page">
        <div className="sf-empty">
          <p className="sf-empty-emoji">🛒</p>
          <h1>Nothing to check out</h1>
          <button className="sf-btn primary" onClick={() => navigate("/products")}>
            Browse products
          </button>
        </div>
      </div>
    );
  }

  const quote = quoteQuery.data;
  const conflicts = quote?.conflicts ?? [];
  const invalidCustomer =
    !customer.name.trim() ||
    customer.phone.trim().length < 6 ||
    (groups.some((group) => group.fulfilment === "delivery") &&
      (!(customer.addressLine1 ?? "").trim() || !(customer.pincode ?? "").trim()));

  const submit = () => {
    setError("");
    if (!customer.name.trim()) return setError("Enter your name");
    if (customer.phone.trim().length < 6) return setError("Enter a valid phone number");
    if (conflicts.length) return setError("Resolve availability conflicts first");
    placeOrder.mutate();
  };

  return (
    <div className="sf-page sf-checkout">
      <div className="sf-section-head">
        <h1>Checkout</h1>
        <span className="sf-muted">{lines.length} item(s)</span>
      </div>

      <div className="sf-checkout-grid">
        <section className="sf-panel">
          <h2>Delivery details</h2>
          <div className="sf-form-grid">
            <label>
              <span>Name</span>
              <input
                value={customer.name}
                onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
              />
            </label>
            <label>
              <span>Phone</span>
              <input
                value={customer.phone}
                onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
              />
            </label>
            <label>
              <span>Email (optional)</span>
              <input
                value={customer.email}
                onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
              />
            </label>
            <label className="full">
              <span>Address</span>
              <input
                value={customer.addressLine1}
                onChange={(e) =>
                  setCustomer({ ...customer, addressLine1: e.target.value })
                }
              />
            </label>
            <label>
              <span>City</span>
              <input
                value={customer.city}
                onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
              />
            </label>
            <label>
              <span>State</span>
              <input
                value={customer.state}
                onChange={(e) => setCustomer({ ...customer, state: e.target.value })}
              />
            </label>
            <label>
              <span>PIN code</span>
              <input
                value={customer.pincode}
                onChange={(e) => setCustomer({ ...customer, pincode: e.target.value })}
              />
            </label>
          </div>
        </section>

        <section className="sf-panel">
          <h2>Fulfilment per shop</h2>
          {quoteQuery.isLoading && <p className="sf-muted">Revalidating stock…</p>}
          {(quote?.groups ?? []).map((group) => (
            <div className="sf-checkout-group" key={group.shop.id}>
              <div className="sf-checkout-group-head">
                <div>
                  <p className="sf-strong">{group.shop.name}</p>
                  <p className="sf-muted small">
                    {group.shop.area} · approx. {group.shop.distanceKm.toFixed(1)} km
                  </p>
                </div>
                <select
                  value={group.fulfilment}
                  onChange={(e) =>
                    setFulfilment((current) => ({
                      ...current,
                      [group.shop.id]: e.target.value === "pickup" ? "pickup" : "delivery",
                    }))
                  }
                >
                  <option value="delivery">Home delivery</option>
                  <option value="pickup">Store pickup</option>
                </select>
              </div>
              {group.lines.map((line) => (
                <div className="sf-checkout-line" key={`${line.productId}-${line.size}`}>
                  <span>
                    {line.productName} · {line.size} × {line.qty}
                    {line.conflict && (
                      <span className="sf-conflict"> · only {line.available} left</span>
                    )}
                  </span>
                  <span>{formatINR(line.lineTotal)}</span>
                </div>
              ))}
              <div className="sf-checkout-totals">
                <span>Subtotal {formatINR(group.subtotal)}</span>
                {group.discount > 0 && (
                  <span>Offers &amp; discount − {formatINR(group.discount)}</span>
                )}
                <span>Delivery {formatINR(group.deliveryFee)}</span>
                <span>Tax {formatINR(group.tax)}</span>
                <span className="sf-strong">{formatINR(group.total)}</span>
              </div>
            </div>
          ))}

          {conflicts.length > 0 && (
            <div className="sf-conflict-box">
              <p className="sf-strong">Availability changed</p>
              {conflicts.map((conflict) => (
                <p key={conflict} className="small">
                  {conflict}
                </p>
              ))}
              <button className="sf-btn ghost small" onClick={() => navigate("/cart")}>
                Edit cart
              </button>
            </div>
          )}
        </section>

        <aside className="sf-panel sf-checkout-summary">
          <h2>Payment summary</h2>
          <div className="sf-promo-row">
            <input
              placeholder="Promo code"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
            />
            <button
              className="sf-btn ghost small"
              type="button"
              onClick={() => setPromoCode(promoInput.trim())}
            >
              Apply
            </button>
          </div>
          {promoCode && !quote?.promotionCode && (
            <p className="sf-muted small">Code “{promoCode}” is not applicable.</p>
          )}
          <div>
            <span className="sf-muted">Subtotal</span>
            <span>{formatINR(quote?.subtotal ?? 0)}</span>
          </div>
          {(quote?.discount ?? 0) > 0 && (
            <div>
              <span className="sf-muted">
                {quote?.promotionCode
                  ? `Discount (${quote.promotionCode})`
                  : "Tag offers"}
              </span>
              <span>− {formatINR(quote?.discount ?? 0)}</span>
            </div>
          )}
          <div>
            <span className="sf-muted">Delivery</span>
            <span>{formatINR(quote?.deliveryFee ?? 0)}</span>
          </div>
          <div>
            <span className="sf-muted">Tax (5%)</span>
            <span>{formatINR(quote?.tax ?? 0)}</span>
          </div>
          <div className="sf-total">
            <span>Total</span>
            <span>{formatINR(quote?.total ?? 0)}</span>
          </div>
          {error && <p className="sf-notice sf-error">{error}</p>}
          <button
            className="sf-btn primary block"
            disabled={
              placeOrder.isPending || conflicts.length > 0 || invalidCustomer
            }
            onClick={submit}
          >
            {placeOrder.isPending ? "Placing order…" : "Place order (sandbox)"}
          </button>
          <p className="sf-muted small">
            Stock and prices are revalidated on the server. Payment is a sandbox
            placeholder — no gateway is charged.
          </p>
        </aside>
      </div>
    </div>
  );
}

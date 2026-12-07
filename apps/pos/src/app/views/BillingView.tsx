import { useDeferredValue, useEffect, useState } from "react";
import { useCustomers, useProducts } from "@shopkid/api";
import type { Product } from "@shopkid/schemas";
import { cartTotals, formatINR, useCartStore } from "@shopkid/state";

function ProductCard({ product }: { product: Product }) {
  const [size, setSize] = useState(product.sizes[0]);
  const addItem = useCartStore((s) => s.addItem);
  const stockFor = (value: string) =>
    product.variants.find((v) => v.size === value)?.stock ?? product.stock;
  const available = stockFor(size);
  const totalOut = product.stock <= 0;

  return (
    <article className={`product-card ${totalOut ? "out" : ""}`}>
      <div className="product-emoji">{product.emoji}</div>
      <div className="product-body">
        <p className="product-name">{product.name}</p>
        <p className="product-meta">
          {formatINR(product.price)} ·{" "}
          <span className={available <= 0 ? "stock-out" : "stock-ok"}>
            {available <= 0 ? `Out of stock (${size})` : `${available} in ${size}`}
          </span>
        </p>
        <div className="product-actions">
          <select value={size} onChange={(e) => setSize(e.target.value)} disabled={totalOut}>
            {product.sizes.map((s) => (
              <option key={s} value={s}>
                {s} ({stockFor(s)})
              </option>
            ))}
          </select>
          <button
            className="btn tiny"
            disabled={available <= 0}
            onClick={() => addItem(product, size)}
          >
            Add
          </button>
        </div>
      </div>
    </article>
  );
}

export function BillingView({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 24;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [deferredSearch]);

  const { data: productPage, isLoading } = useProducts(
    shopId,
    deferredSearch,
    page,
    PAGE_SIZE,
  );
  const products = productPage?.items ?? [];
  const totalProducts = productPage?.total ?? 0;

  const [customerQuery, setCustomerQuery] = useState("");
  const deferredCustomerQuery = useDeferredValue(customerQuery);
  const { data: customerPage } = useCustomers(shopId, deferredCustomerQuery, 1, 8);
  const customers = customerPage?.items ?? [];

  const lines = useCartStore((s) => s.lines);
  const customerId = useCartStore((s) => s.customerId);
  const customerName = useCartStore((s) => s.customerName);
  const discount = useCartStore((s) => s.discount);
  const setCustomer = useCartStore((s) => s.setCustomer);
  const setDiscount = useCartStore((s) => s.setDiscount);
  const setQty = useCartStore((s) => s.setQty);
  const removeLine = useCartStore((s) => s.removeLine);
  const clear = useCartStore((s) => s.clear);
  const [message, setMessage] = useState("");

  const totals = cartTotals(lines, discount);

  const completeSale = () => {
    if (!lines.length) return;
    setMessage(`Sale completed · ${formatINR(totals.total)} (demo, inventory decremented in UI)`);
    clear();
  };

  return (
    <div className="billing-grid">
      <section className="panel catalog-panel">
        <div className="panel-head">
          <h2>Products · {shopId.toUpperCase()}</h2>
          <input
            className="search compact"
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="catalog-scroll">
          {isLoading && <p className="muted pad">Loading catalogue…</p>}
          <div className="catalog-grid">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          {!isLoading && !products.length && (
            <p className="muted pad">No products match “{search}”.</p>
          )}
        </div>
        <div className="pager">
          <span className="muted tiny">
            {totalProducts ? `${productPage!.offset + 1}–${Math.min(productPage!.offset + PAGE_SIZE, totalProducts)} of ${totalProducts}` : "0"} products
          </span>
          <div className="pager-buttons">
            <button className="btn tiny" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Prev
            </button>
            <span className="muted tiny">Page {page}</span>
            <button
              className="btn tiny"
              disabled={page * PAGE_SIZE >= totalProducts}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <section className="panel cart-panel">
        <div className="panel-head">
          <h2>Current bill</h2>
          <button className="link" onClick={clear}>
            Clear
          </button>
        </div>

        <div className="cart-customer">
          <p className="field-label">Customer</p>
          {customerId ? (
            <div className="attached-customer">
              <span className="strong">👤 {customerName ?? `#${customerId}`}</span>
              <button className="link" onClick={() => setCustomer(null, null)}>
                Change
              </button>
            </div>
          ) : (
            <>
              <input
                className="customer-search"
                placeholder="Search name or phone…"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
              />
              {deferredCustomerQuery.trim().length >= 2 && (
                <div className="customer-results">
                  {customers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomer(c.id, c.name);
                        setCustomerQuery("");
                      }}
                    >
                      <span className="strong">{c.name}</span>
                      <span className="muted tiny">{c.mobile}</span>
                    </button>
                  ))}
                  {!customers.length && (
                    <p className="muted tiny pad">No customer found.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="cart-lines">
          {!lines.length && <p className="muted pad">No items yet. Add a product to start billing.</p>}
          {lines.map((l) => (
            <div className="cart-line" key={`${l.productId}-${l.size}`}>
              <div className="cart-line-main">
                <p className="strong">{l.name}</p>
                <p className="muted small">
                  {l.size} · {formatINR(l.price)}
                </p>
              </div>
              <div className="qty">
                <button onClick={() => setQty(l.productId, l.size, l.qty - 1)}>−</button>
                <span>{l.qty}</span>
                <button onClick={() => setQty(l.productId, l.size, l.qty + 1)}>+</button>
              </div>
              <p className="strong">{formatINR(l.price * l.qty)}</p>
              <button className="link danger" onClick={() => removeLine(l.productId, l.size)}>
                ✕
              </button>
            </div>
          ))}
        </div>

        <div className="cart-totals">
          <div className="row">
            <span>Subtotal</span>
            <span>{formatINR(totals.subtotal)}</span>
          </div>
          <div className="row">
            <label>
              Discount
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
              />
            </label>
            <span>− {formatINR(totals.discount)}</span>
          </div>
          <div className="row">
            <span>Tax (5%)</span>
            <span>{formatINR(totals.tax)}</span>
          </div>
          <div className="row total">
            <span>Total</span>
            <span>{formatINR(totals.total)}</span>
          </div>
        </div>
      </section>

      <aside className="panel checkout-panel">
        <div className="amount-card">
          <p className="muted small">Amount payable</p>
          <p className="amount">{formatINR(totals.total)}</p>
          <p className="muted small">
            {totals.count} item(s) · {customerName ?? "Walk-in"}
          </p>
        </div>
        <div className="pay-methods">
          {["Cash", "UPI", "Card", "Split"].map((m, i) => (
            <button key={m} className={`pay ${i === 0 ? "active" : ""}`}>
              {m}
            </button>
          ))}
        </div>
        <button className="btn primary block" onClick={completeSale} disabled={!lines.length}>
          Complete sale
        </button>
        <p className="muted tiny center">Simulated · no real payment taken</p>
        {message && <p className="notice success">{message}</p>}
      </aside>
    </div>
  );
}

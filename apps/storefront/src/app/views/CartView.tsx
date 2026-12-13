import { formatINR } from "@shopkid/state";
import { groupByShop, useStoreCart } from "../cart";
import { navigate } from "../router";

export function CartView() {
  const lines = useStoreCart((state) => state.lines);
  const setQty = useStoreCart((state) => state.setQty);
  const remove = useStoreCart((state) => state.remove);
  const clear = useStoreCart((state) => state.clearCart);

  if (!lines.length) {
    return (
      <div className="sf-page">
        <div className="sf-empty">
          <p className="sf-empty-emoji">🛒</p>
          <h1>Your cart is empty</h1>
          <p className="sf-muted">Add something cute from the catalogue.</p>
          <button className="sf-btn primary" onClick={() => navigate("/products")}>
            Browse products
          </button>
        </div>
      </div>
    );
  }

  const groups = groupByShop(lines);
  const grandTotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);

  return (
    <div className="sf-page sf-cart">
      <div className="sf-section-head">
        <h1>Your cart</h1>
        <button className="sf-link" onClick={clear}>
          Clear cart
        </button>
      </div>

      {groups.map((group) => {
        const subtotal = group.lines.reduce(
          (sum, line) => sum + line.unitPrice * line.qty,
          0,
        );
        return (
          <section className="sf-cart-group" key={group.shopId}>
            <div className="sf-cart-group-head">
              <div>
                <p className="sf-strong">{group.shopName}</p>
                <p className="sf-muted small">
                  Fulfilled by this shop · own delivery / pickup
                </p>
              </div>
              <span className="sf-muted">{formatINR(subtotal)}</span>
            </div>
            {group.lines.map((line) => (
              <div className="sf-cart-line" key={line.itemId}>
                <div className="sf-cart-thumb">
                  {line.image ? (
                    <img src={line.image} alt={line.productName} />
                  ) : (
                    <span>👕</span>
                  )}
                </div>
                <div className="sf-cart-main">
                  <p className="sf-strong">{line.productName}</p>
                  <p className="sf-muted small">
                    Size {line.size} · {formatINR(line.unitPrice)}
                    {line.conflict ? " · stock changed" : ""}
                  </p>
                </div>
                <div className="sf-qty">
                  <button onClick={() => void setQty(line.itemId, line.qty - 1)}>
                    −
                  </button>
                  <span>{line.qty}</span>
                  <button onClick={() => void setQty(line.itemId, line.qty + 1)}>+</button>
                </div>
                <p className="sf-strong">{formatINR(line.lineTotal)}</p>
                <button
                  className="sf-link danger"
                  onClick={() => void remove(line.itemId)}
                >
                  ✕
                </button>
              </div>
            ))}
          </section>
        );
      })}

      <section className="sf-cart-summary">
        <div>
          <span className="sf-muted">Subtotal</span>
          <span>{formatINR(grandTotal)}</span>
        </div>
        <div>
          <span className="sf-muted">Delivery</span>
          <span className="sf-muted">Calculated per shop at checkout</span>
        </div>
        <div className="sf-total">
          <span>Total</span>
          <span>{formatINR(grandTotal)}</span>
        </div>
        <button
          className="sf-btn primary block"
          onClick={() => navigate("/checkout")}
        >
          Proceed to checkout
        </button>
        <p className="sf-muted small">
          Stock and prices are revalidated at checkout. Delivery is charged per
          shop group.
        </p>
      </section>
    </div>
  );
}

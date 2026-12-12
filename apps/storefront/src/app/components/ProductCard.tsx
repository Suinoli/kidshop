import type { StoreProductSummary } from "@shopkid/api";
import { formatINR } from "@shopkid/state";
import { navigate } from "../router";

export function ProductCard({ product }: { product: StoreProductSummary }) {
  const discount =
    product.discountPercent > 0
      ? Math.round(product.discountPercent)
      : product.priceWithTax > product.price
        ? Math.round(((product.priceWithTax - product.price) / product.priceWithTax) * 100)
        : 0;

  return (
    <article
      className="sf-card"
      onClick={() => navigate(`/product/${product.id}`)}
      role="link"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter") navigate(`/product/${product.id}`);
      }}
    >
      <div className="sf-card-media">
        {product.image ? (
          <img src={product.image} alt={product.name} loading="lazy" />
        ) : (
          <span className="sf-card-emoji">👕</span>
        )}
        {discount > 0 && <span className="sf-discount">−{discount}%</span>}
        {!product.inStock && <span className="sf-oos">Out of stock</span>}
      </div>
      <div className="sf-card-body">
        <p className="sf-card-name">{product.name}</p>
        <p className="sf-card-shop">
          {product.shop.name} · {product.shop.area}
        </p>
        <div className="sf-card-price">
          <strong>{formatINR(product.price)}</strong>
          {product.priceWithTax > product.price && (
            <span className="sf-mrp">{formatINR(product.priceWithTax)}</span>
          )}
        </div>
        <p className="sf-card-sizes">
          {product.sizes.slice(0, 4).join(" · ")}
          {product.sizes.length > 4 ? " …" : ""}
        </p>
      </div>
    </article>
  );
}

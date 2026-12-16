import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchStoreProduct } from "@shopkid/api";
import { formatINR } from "@shopkid/state";
import { ProductCard } from "../components/ProductCard";
import { useStoreCart } from "../cart";
import { navigate } from "../router";

export function ProductView({ id }: { id: number }) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["store-product", id],
    queryFn: () => fetchStoreProduct(id),
    enabled: Number.isFinite(id),
  });
  const add = useStoreCart((state) => state.add);
  const [size, setSize] = useState("");
  const [added, setAdded] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    if (!data) return;
    const inStock = data.variants.find((variant) => variant.inStock);
    setSize(inStock?.size ?? data.variants[0]?.size ?? "");
    setActiveImage(0);
  }, [data]);

  if (isLoading) return <p className="sf-muted sf-pad">Loading product…</p>;
  if (isError || !data) {
    return (
      <p className="sf-notice sf-error">
        Could not load this product. {(error as Error | undefined)?.message}
      </p>
    );
  }

  const variant = data.variants.find((item) => item.size === size) ?? data.variants[0];
  const galleryImages = data.images.filter((item) => item.kind !== "size_chart");
  const sizeChartImages = data.images.filter((item) => item.kind === "size_chart");
  const image = galleryImages[activeImage]?.url ?? data.image ?? null;

  const addToCart = () => {
    if (!variant || !variant.inStock) return;
    void add({ productId: data.id, size: variant.size, qty: 1 });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2000);
  };

  return (
    <div className="sf-page sf-pdp">
      <div className="sf-pdp-media">
        <div className="sf-pdp-image">
          {image ? <img src={image} alt={data.name} /> : <span>👗</span>}
        </div>
        {galleryImages.length > 1 && (
          <div className="sf-thumbs">
            {galleryImages.map((item, index) => (
              <button
                key={item.url}
                className={index === activeImage ? "active" : ""}
                onClick={() => setActiveImage(index)}
              >
                <img src={item.url} alt={item.alt || data.name} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sf-pdp-info">
        <p className="sf-eyebrow">{data.category || "Kids fashion"}</p>
        <h1>{data.name}</h1>
        <p className="sf-muted">
          {data.brand || "Independent boutique"} · {data.ageRange || "All ages"}
        </p>
        {data.tags.length > 0 && (
          <div className="sf-tags">
            {data.tags.map((tag) => (
              <span key={tag} className="sf-tag">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="sf-pdp-price">
          <strong>{formatINR(variant?.price ?? data.price)}</strong>
          {data.priceWithTax > data.price && (
            <span className="sf-mrp">{formatINR(data.priceWithTax)}</span>
          )}
          {data.discountPercent > 0 && (
            <span className="sf-discount">{Math.round(data.discountPercent)}% off</span>
          )}
        </div>

        <p className="sf-muted">
          {data.inStock ? "In stock — ready to ship" : "Currently out of stock"}
        </p>

        <div className="sf-size-row">
          {data.variants.map((item) => (
            <button
              key={item.id}
              className={`sf-size ${item.size === size ? "active" : ""}`}
              disabled={!item.inStock}
              onClick={() => setSize(item.size)}
            >
              {item.size}
            </button>
          ))}
        </div>

        <button
          className="sf-btn primary block"
          disabled={!variant?.inStock}
          onClick={addToCart}
        >
          {added ? "Added to cart ✓" : variant?.inStock ? "Add to cart" : "Out of stock"}
        </button>

        <button className="sf-btn ghost block" onClick={() => navigate("/cart")}>
          View cart
        </button>

        <div className="sf-seller-block">
          <span className="sf-shop-avatar">{data.shop.name.charAt(0)}</span>
          <div>
            <p className="sf-strong">Sold by {data.shop.name}</p>
            <p className="sf-muted">
              {data.shop.area} · approx. {data.shop.distanceKm.toFixed(1)} km
            </p>
          </div>
          <button
            className="sf-link"
            onClick={() => navigate(`/shops/${data.shop.id}`)}
          >
            View shop →
          </button>
        </div>

        {sizeChartImages.length > 0 && (
          <div className="sf-size-chart">
            <h3>Size chart</h3>
            {sizeChartImages.map((item) => (
              <img
                key={item.url}
                src={item.url}
                alt={item.alt || `${data.name} size chart`}
              />
            ))}
          </div>
        )}

        <div className="sf-details">
          {data.description && <p>{data.description}</p>}
          <dl>
            {data.material && (
              <>
                <dt>Material</dt>
                <dd>{data.material}</dd>
              </>
            )}
            {data.care && (
              <>
                <dt>Care</dt>
                <dd>{data.care}</dd>
              </>
            )}
            {data.fit && (
              <>
                <dt>Fit</dt>
                <dd>{data.fit}</dd>
              </>
            )}
            {data.safetyInfo && (
              <>
                <dt>Safety</dt>
                <dd>{data.safetyInfo}</dd>
              </>
            )}
          </dl>
          <p className="sf-muted small">
            Delivery and returns are handled by the shop. Pickup may be available
            near {data.shop.area}.
          </p>
        </div>
      </div>

      {data.related.length > 0 && (
        <section className="sf-section sf-related">
          <div className="sf-section-head">
            <h2>You may also like</h2>
          </div>
          <div className="sf-grid">
            {data.related.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { fetchStoreHome } from "@shopkid/api";
import { ProductCard } from "../components/ProductCard";
import { navigate } from "../router";

export function HomeView() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["store-home"],
    queryFn: fetchStoreHome,
  });

  if (isLoading) return <p className="sf-muted sf-pad">Loading storefront…</p>;
  if (isError) {
    return (
      <p className="sf-notice sf-error">
        Cannot reach the storefront API. {(error as Error).message}
      </p>
    );
  }

  return (
    <div className="sf-page">
      <section className="sf-hero">
        <div>
          <p className="sf-eyebrow">Multi-shop kids fashion</p>
          <h1>One cart. Every local boutique.</h1>
          <p className="sf-hero-copy">
            Discover party wear, everyday essentials and festive favourites from
            independent kids shops near you.
          </p>
          <div className="sf-hero-actions">
            <button className="sf-btn primary" onClick={() => navigate("/products")}>
              Shop all
            </button>
            <button className="sf-btn ghost" onClick={() => navigate("/shops")}>
              Browse shops
            </button>
          </div>
        </div>
        <div className="sf-hero-art" aria-hidden>
          🎈👗🧸
        </div>
      </section>

      <section className="sf-section">
        <div className="sf-section-head">
          <h2>Shop by category</h2>
        </div>
        <div className="sf-chips">
          {(data?.categories ?? []).map((category) => (
            <button
              key={category}
              className="sf-chip"
              onClick={() => navigate(`/products?category=${encodeURIComponent(category)}`)}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      <section className="sf-section">
        <div className="sf-section-head">
          <h2>Featured picks</h2>
          <button className="sf-link" onClick={() => navigate("/products")}>
            View all →
          </button>
        </div>
        <div className="sf-grid">
          {(data?.featured ?? []).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="sf-section">
        <div className="sf-section-head">
          <h2>New arrivals</h2>
        </div>
        <div className="sf-grid">
          {(data?.newArrivals ?? []).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="sf-section">
        <div className="sf-section-head">
          <h2>Shops near you</h2>
          <button className="sf-link" onClick={() => navigate("/shops")}>
            All shops →
          </button>
        </div>
        <div className="sf-shop-grid">
          {(data?.shops ?? []).map((shop) => (
            <button
              key={shop.id}
              className="sf-shop-card"
              onClick={() => navigate(`/shops/${shop.id}`)}
            >
              <span className="sf-shop-avatar">{shop.name.charAt(0)}</span>
              <span>
                <strong>{shop.name}</strong>
                <span className="sf-muted">
                  {shop.area} · {shop.distanceKm.toFixed(1)} km
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

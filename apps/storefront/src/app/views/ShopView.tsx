import { useQuery } from "@tanstack/react-query";
import { fetchStoreShop } from "@shopkid/api";
import { ProductCard } from "../components/ProductCard";

export function ShopView({ id }: { id: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["store-shop", id],
    queryFn: () => fetchStoreShop(id),
  });

  if (isLoading) return <p className="sf-muted sf-pad">Loading shop…</p>;
  if (isError || !data) {
    return <p className="sf-notice sf-error">Shop not found.</p>;
  }

  return (
    <div className="sf-page">
      <section className="sf-shop-hero">
        <span className="sf-shop-avatar large">{data.name.charAt(0)}</span>
        <div>
          <h1>{data.name}</h1>
          <p className="sf-muted">
            {data.area} · approx. {data.distanceKm.toFixed(1)} km away
          </p>
        </div>
      </section>

      <section className="sf-section">
        <div className="sf-section-head">
          <h2>Products from this shop</h2>
          <span className="sf-muted">{data.products.length} items</span>
        </div>
        <div className="sf-grid">
          {data.products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        {!data.products.length && (
          <p className="sf-muted sf-pad">This shop has no published products yet.</p>
        )}
      </section>
    </div>
  );
}

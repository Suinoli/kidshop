import { useQuery } from "@tanstack/react-query";
import { fetchStoreShops } from "@shopkid/api";
import { navigate } from "../router";

export function ShopsView() {
  const { data, isLoading } = useQuery({
    queryKey: ["store-shops"],
    queryFn: fetchStoreShops,
  });

  return (
    <div className="sf-page">
      <div className="sf-section-head">
        <h1>Discover shops</h1>
      </div>
      {isLoading ? (
        <p className="sf-muted sf-pad">Loading shops…</p>
      ) : (
        <div className="sf-shop-grid wide">
          {(data ?? []).map((shop) => (
            <button
              key={shop.id}
              className="sf-shop-card"
              onClick={() => navigate(`/shops/${shop.id}`)}
            >
              <span className="sf-shop-avatar">{shop.name.charAt(0)}</span>
              <span>
                <strong>{shop.name}</strong>
                <span className="sf-muted">
                  {shop.area} · {shop.distanceKm.toFixed(1)} km away
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

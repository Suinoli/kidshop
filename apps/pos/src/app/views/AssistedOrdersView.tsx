import { useAssistedOrders, useShops } from "@shopkid/api";
import { formatINR } from "@shopkid/state";

const STATUS_LABEL: Record<string, string> = {
  booked: "Booked",
  picked_up: "Picked up",
  out_for_delivery: "Out for delivery",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function AssistedOrdersView({ shopId }: { shopId: string }) {
  const { data: orders, isLoading } = useAssistedOrders(shopId);
  const { data: shops } = useShops();
  const shopName = (id: string) => shops?.find((s) => s.id === id)?.name ?? id;

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Assisted orders booked by this shop</h2>
        <span className="muted tiny">Shop {shopId.toUpperCase()} as agent</span>
      </div>

      {isLoading && <p className="muted pad">Loading assisted orders…</p>}
      {!isLoading && !orders?.length && (
        <p className="muted pad">
          No assisted orders yet. Book one from the Cross-store tab.
        </p>
      )}

      <div className="order-list">
        {(orders ?? []).map((o) => (
          <article className="order-card" key={o.id}>
            <div className="order-top">
              <div>
                <p className="strong">
                  {o.id} · {o.productName}
                </p>
                <p className="muted tiny">
                  Seller of record: {shopName(o.sellerOfRecordShopId)} · Fulfilment (pickup &
                  delivery): {shopName(o.fulfilmentShopId)}
                </p>
              </div>
              <span className={`chip status-${o.status}`}>{STATUS_LABEL[o.status] ?? o.status}</span>
            </div>
            <div className="order-fin">
              <span>Price {formatINR(o.price)}</span>
              <span>
                Commission {formatINR(o.commissionAmount)} ({Math.round(o.commissionRate * 100)}%)
              </span>
              <span className="muted">Paid by {shopName(o.commissionPaidByShopId)}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

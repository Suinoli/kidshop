import { useDeferredValue, useMemo, useState } from "react";
import { useCreateAssistedOrder, useCrossStore, useShops } from "@shopkid/api";
import type { Product } from "@shopkid/schemas";
import { formatINR, useCartStore } from "@shopkid/state";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";

export function CrossStoreView({ shopId }: { shopId: string }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const { data: products, isLoading } = useCrossStore(deferredQuery, shopId);
  const { data: shops } = useShops();
  const customerId = useCartStore((s) => s.customerId);
  const createOrder = useCreateAssistedOrder();
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const shopName = (id: string) => shops?.find((s) => s.id === id)?.name ?? id;
  const shopDistance = (id: string) => shops?.find((s) => s.id === id)?.distanceKm ?? 0;

  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Product",
        cell: (info) => (
          <div>
            <p className="strong">
              {info.row.original.emoji} {info.getValue<string>()}
            </p>
            <p className="muted tiny">{info.row.original.category}</p>
          </div>
        ),
      },
      {
        accessorKey: "shopId",
        header: "Owning shop",
        cell: (info) => (
          <div>
            <p>{shopName(info.getValue<string>())}</p>
            <p className="muted tiny">seller of record</p>
          </div>
        ),
      },
      {
        accessorKey: "price",
        header: "Price",
        cell: (info) => formatINR(info.getValue<number>()),
      },
      {
        accessorKey: "stock",
        header: "Stock",
        cell: (info) =>
          info.getValue<number>() > 0 ? (
            <span className="stock-ok">{info.getValue<number>()} available</span>
          ) : (
            <span className="stock-out">Out of stock</span>
          ),
      },
      {
        id: "commission",
        header: "Agent commission",
        cell: (info) => {
          const p = info.row.original;
          return (
            <div>
              <p className="strong">{formatINR(Math.round(p.price * 0.08))}</p>
              <p className="muted tiny">paid by owning shop</p>
            </div>
          );
        },
      },
      {
        id: "action",
        header: "",
        cell: (info) => {
          const p = info.row.original;
          const out = p.stock <= 0;
          return (
            <button
              className="btn tiny primary"
              disabled={out || createOrder.isPending}
              onClick={() => {
                setBanner(null);
                createOrder.mutate(
                  { productId: p.id, referringShopId: shopId, customerId: customerId ?? undefined },
                  {
                    onSuccess: (order) =>
                      setBanner({
                        kind: "ok",
                        text: `Booked ${order.id} · ${order.productName}. Agent commission ${formatINR(order.commissionAmount)} (paid by ${shopName(order.owningShopId)}).`,
                      }),
                    onError: (err) =>
                      setBanner({ kind: "err", text: err.message }),
                  },
                );
              }}
            >
              Book assisted order
            </button>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shops, shopId, customerId, createOrder.isPending],
  );

  const table = useReactTable({
    data: products ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="cross-store">
      <div className="decision-banner">
        <strong>Assisted order model:</strong> the booking shop is responsible for pickup &amp;
        delivery. The owning shop is the seller of record and pays the agent commission. The
        referring shop is an agent.
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Cross-store availability</h2>
          <input
            className="search"
            placeholder="Search a product across other shops…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {banner && (
          <p className={`notice ${banner.kind === "ok" ? "success" : "error"}`}>{banner.text}</p>
        )}

        {isLoading ? (
          <p className="muted pad">Searching other shops…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((h) => (
                      <th key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
                {!table.getRowModel().rows.length && (
                  <tr>
                    <td colSpan={columns.length} className="muted center pad">
                      No matching products at other shops.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

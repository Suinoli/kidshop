import { useEffect, useState } from "react";
import { useShops } from "@shopkid/api";
import { useAuthStore, useCartStore } from "@shopkid/state";
import { BillingView } from "./views/BillingView";
import { CrmView } from "./views/CrmView";
import { CrossStoreView } from "./views/CrossStoreView";
import { AssistedOrdersView } from "./views/AssistedOrdersView";
import { LoginView } from "./views/LoginView";
import { SalesView } from "./views/SalesView";

type Tab = "billing" | "crm" | "cross-store" | "sales" | "assisted";

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "billing", label: "Billing", icon: "🧾" },
  { key: "crm", label: "CRM", icon: "👥" },
  { key: "cross-store", label: "Cross-store", icon: "🔄" },
  { key: "sales", label: "Orders", icon: "📋" },
  { key: "assisted", label: "Assisted", icon: "📦" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("billing");
  const { data: shops } = useShops();
  const session = useAuthStore((s) => s.session);
  const clear = useAuthStore((s) => s.clear);
  const setShop = useCartStore((s) => s.setShop);
  const shopId = session?.employee.shopId ?? "s1";
  const canViewSales = Boolean(
    session?.employee.permissions.some((permission) =>
      ["pos.billing", "orders.manage", "reports.view"].includes(permission),
    ),
  );

  useEffect(() => {
    if (session) setShop(shopId);
  }, [session, shopId, setShop]);

  useEffect(() => {
    if (tab === "sales" && !canViewSales) setTab("billing");
  }, [tab, canViewSales]);

  useEffect(() => {
    const onUnauthorized = () => clear();
    window.addEventListener("shopkid:unauthorized", onUnauthorized);
    return () => window.removeEventListener("shopkid:unauthorized", onUnauthorized);
  }, [clear]);

  if (!session) {
    return <LoginView />;
  }

  const shop = shops?.find((s) => s.id === shopId);
  const employee = session.employee;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">S</span>
          <div>
            <p className="brand-name">ShopKid POS</p>
            <p className="brand-sub">
              {shop ? `${shop.name} · ${shop.area}` : "Loading shop…"}
            </p>
          </div>
        </div>

        <div className="topbar-right">
          <span className="employee-chip">
            {employee.name} · {employee.role.replace("_", " ")}
          </span>
          <span className="online-pill">
            <span className="dot" /> Online
          </span>
          <button className="btn tiny ghost-light" onClick={clear}>
            Sign out
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Sections">
        {TABS.filter((t) => t.key !== "sales" || canViewSales).map((t) => (
          <button
            key={t.key}
            className={`tab ${tab === t.key ? "active" : ""}`}
            onClick={() => setTab(t.key)}
          >
            <span aria-hidden>{t.icon}</span> {t.label}
          </button>
        ))}
      </nav>

      <main className="main">
        {tab === "billing" && <BillingView shopId={shopId} />}
        {tab === "crm" && <CrmView shopId={shopId} />}
        {tab === "cross-store" && <CrossStoreView shopId={shopId} />}
        {tab === "sales" && canViewSales && <SalesView shopId={shopId} />}
        {tab === "assisted" && <AssistedOrdersView shopId={shopId} />}
      </main>
    </div>
  );
}

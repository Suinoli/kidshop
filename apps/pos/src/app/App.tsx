import { useEffect, useState } from "react";
import { useShops } from "@shopkid/api";
import { useAuthStore, useCartStore } from "@shopkid/state";
import { BillingView } from "./views/BillingView";
import { CrmView } from "./views/CrmView";
import { CrossStoreView } from "./views/CrossStoreView";
import { LeadsView } from "./views/LeadsView";
import { MarketingView } from "./views/MarketingView";
import { AssistedOrdersView } from "./views/AssistedOrdersView";
import { LoginView } from "./views/LoginView";
import { LockScreen } from "./views/LockScreen";
import { ProductView } from "./views/ProductView";
import { PurchasesView } from "./views/PurchasesView";
import { SalesView } from "./views/SalesView";
import { SettingsView } from "./views/SettingsView";

type Tab =
  | "billing"
  | "crm"
  | "leads"
  | "marketing"
  | "cross-store"
  | "sales"
  | "purchases"
  | "products"
  | "assisted"
  | "settings";

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "billing", label: "Billing", icon: "🧾" },
  { key: "sales", label: "Orders", icon: "📋" },
  { key: "purchases", label: "Purchases", icon: "🛒" },
  { key: "products", label: "Products", icon: "👕" },
  { key: "crm", label: "CRM", icon: "👥" },
  { key: "leads", label: "Leads", icon: "🎯" },
  { key: "marketing", label: "Marketing", icon: "📣" },
  { key: "cross-store", label: "Cross-store", icon: "🔄" },
  { key: "assisted", label: "Assisted", icon: "📦" },
  { key: "settings", label: "Settings", icon: "⚙️" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("billing");
  const [navCollapsed, setNavCollapsed] = useState(() => {
    try {
      return localStorage.getItem("shopkid-nav-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const { data: shops } = useShops();
  const session = useAuthStore((s) => s.session);
  const locked = useAuthStore((s) => s.locked);
  const lock = useAuthStore((s) => s.lock);
  const clear = useAuthStore((s) => s.clear);
  const setShop = useCartStore((s) => s.setShop);
  const shopId = session?.employee.shopId ?? "s1";
  const canViewSales = Boolean(
    session?.employee.permissions.some((permission) =>
      ["pos.billing", "orders.manage", "reports.view"].includes(permission),
    ),
  );
  const canManageProducts = Boolean(
    session?.employee.permissions.includes("products.manage"),
  );
  const canManagePurchases = Boolean(
    session?.employee.permissions.some((permission) =>
      ["inventory.manage", "orders.manage"].includes(permission),
    ),
  );
  const canManageSettings = Boolean(
    session?.employee.permissions.includes("settings.manage"),
  );

  useEffect(() => {
    if (session) setShop(shopId);
  }, [session, shopId, setShop]);

  useEffect(() => {
    if (tab === "sales" && !canViewSales) setTab("billing");
    if (tab === "purchases" && !canManagePurchases) setTab("billing");
    if (tab === "products" && !canManageProducts) setTab("billing");
    if (tab === "settings" && !canManageSettings) setTab("billing");
  }, [tab, canViewSales, canManagePurchases, canManageProducts, canManageSettings]);

  const toggleNav = () => {
    setNavCollapsed((previous) => {
      const next = !previous;
      try {
        localStorage.setItem("shopkid-nav-collapsed", next ? "1" : "0");
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  useEffect(() => {
    const onUnauthorized = () => clear();
    window.addEventListener("shopkid:unauthorized", onUnauthorized);
    return () => window.removeEventListener("shopkid:unauthorized", onUnauthorized);
  }, [clear]);

  if (!session) {
    return <LoginView />;
  }

  if (locked) {
    return <LockScreen />;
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
          <button className="btn tiny ghost-light" onClick={lock}>
            🔒 Lock
          </button>
          <button className="btn tiny ghost-light" onClick={clear}>
            Sign out
          </button>
        </div>
      </header>

      <div className="app-body">
        <nav
          className={`sidebar ${navCollapsed ? "collapsed" : ""}`}
          aria-label="Sections"
        >
          <div className="sidebar-head">
            <p className="sidebar-label">Workspace</p>
            <button
              className="sidebar-toggle"
              type="button"
              onClick={toggleNav}
              title={navCollapsed ? "Expand navigation" : "Collapse navigation"}
              aria-label={navCollapsed ? "Expand navigation" : "Collapse navigation"}
              aria-expanded={!navCollapsed}
            >
              {navCollapsed ? "»" : "«"}
            </button>
          </div>
          {TABS.filter(
            (t) =>
              (t.key !== "sales" || canViewSales) &&
              (t.key !== "purchases" || canManagePurchases) &&
              (t.key !== "products" || canManageProducts) &&
              (t.key !== "settings" || canManageSettings),
          ).map((t) => (
            <button
              key={t.key}
              className={`nav-item ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
              title={navCollapsed ? t.label : undefined}
            >
              <span aria-hidden>{t.icon}</span>{" "}
              <span className="nav-label">{t.label}</span>
            </button>
          ))}
        </nav>

        <main className="main">
          {tab === "billing" && <BillingView shopId={shopId} />}
          {tab === "crm" && <CrmView shopId={shopId} />}
          {tab === "leads" && <LeadsView shopId={shopId} />}
          {tab === "marketing" && <MarketingView shopId={shopId} />}
          {tab === "cross-store" && <CrossStoreView shopId={shopId} />}
          {tab === "sales" && canViewSales && <SalesView shopId={shopId} />}
          {tab === "purchases" && canManagePurchases && (
            <PurchasesView shopId={shopId} />
          )}
          {tab === "products" && canManageProducts && <ProductView shopId={shopId} />}
          {tab === "assisted" && <AssistedOrdersView shopId={shopId} />}
          {tab === "settings" && canManageSettings && <SettingsView shopId={shopId} />}
        </main>
      </div>
    </div>
  );
}

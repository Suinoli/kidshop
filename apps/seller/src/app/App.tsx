import { useEffect, useState } from "react";
import { useShops } from "@shopkid/api";
import { useAuthStore } from "@shopkid/state";
import { LoginView } from "./views/LoginView";
import { OverviewView } from "./views/OverviewView";
import { OnboardingView } from "./views/OnboardingView";
import { InventoryView } from "./views/InventoryView";
import { ChannelsView } from "./views/ChannelsView";
import { StaffView } from "./views/StaffView";

type View = "overview" | "onboarding" | "inventory" | "channels" | "staff";

const ROLE_LABEL: Record<string, string> = {
  store_admin: "Store admin",
  manager: "Manager",
  cashier: "Cashier",
  inventory: "Inventory",
};

export default function App() {
  const session = useAuthStore((s) => s.session);
  const clear = useAuthStore((s) => s.clear);
  const { data: shops } = useShops();
  const [view, setView] = useState<View>("overview");

  useEffect(() => {
    if (!session) {
      setView("overview");
      return;
    }
    if (view === "staff" && !session.employee.permissions.includes("staff.manage")) {
      setView("overview");
    }
  }, [session, view]);

  useEffect(() => {
    const onUnauthorized = () => clear();
    window.addEventListener("shopkid:unauthorized", onUnauthorized);
    return () => window.removeEventListener("shopkid:unauthorized", onUnauthorized);
  }, [clear]);

  if (!session) {
    return <LoginView />;
  }

  const employee = session.employee;
  const shop = shops?.find((s) => s.id === employee.shopId);
  const canManageStaff = employee.permissions.includes("staff.manage");
  const canManageSettings = employee.permissions.includes("settings.manage");
  const canManageInventory = employee.permissions.includes("inventory.manage");

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="side-brand">
          <span className="brand-mark">S</span>
          <div>
            <p className="side-name">ShopKid</p>
            <p className="side-sub">Seller</p>
          </div>
        </div>

        <div className="shop-card">
          <p className="shop-title">{shop?.name ?? employee.shopId.toUpperCase()}</p>
          <p className="shop-sub">{shop?.area ?? "—"}</p>
        </div>

        <nav className="side-nav">
          <button
            className={`side-link ${view === "overview" ? "active" : ""}`}
            onClick={() => setView("overview")}
          >
            📊 Overview
          </button>
          <button
            className={`side-link ${view === "onboarding" ? "active" : ""}`}
            onClick={() => setView("onboarding")}
          >
            🚀 Onboarding
          </button>
          <button
            className={`side-link ${view === "inventory" ? "active" : ""}`}
            onClick={() => setView("inventory")}
          >
            📦 Inventory
          </button>
          <button
            className={`side-link ${view === "channels" ? "active" : ""}`}
            onClick={() => setView("channels")}
          >
            🛰️ Channels
          </button>
          {canManageStaff && (
            <button
              className={`side-link ${view === "staff" ? "active" : ""}`}
              onClick={() => setView("staff")}
            >
              🧑‍💼 Staff
            </button>
          )}
        </nav>

        <div className="side-user">
          <p className="strong">{employee.name}</p>
          <p className="side-sub">
            {ROLE_LABEL[employee.role] ?? employee.role} · {employee.email}
          </p>
          <button className="btn tiny ghost" onClick={clear}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="content">
        {view === "overview" && <OverviewView employee={employee} shopName={shop?.name ?? ""} />}
        {view === "onboarding" && <OnboardingView canManage={canManageSettings} />}
        {view === "inventory" && <InventoryView canManage={canManageInventory} />}
        {view === "channels" && <ChannelsView canManage={canManageSettings} />}
        {view === "staff" && canManageStaff && (
          <StaffView shopId={employee.shopId} canManage />
        )}
        {view === "staff" && !canManageStaff && (
          <p className="pad muted">You do not have permission to manage staff.</p>
        )}
      </main>
    </div>
  );
}

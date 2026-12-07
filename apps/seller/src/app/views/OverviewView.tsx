import { useProductSummary, useStaff } from "@shopkid/api";
import type { Employee, Permission } from "@shopkid/schemas";
import { formatINR } from "@shopkid/state";

const PERMISSION_LABEL: Record<Permission, string> = {
  "pos.billing": "POS billing",
  "orders.manage": "Orders",
  "inventory.manage": "Inventory",
  "products.manage": "Products",
  "reports.view": "Reports",
  "staff.manage": "Staff management",
  "settings.manage": "Settings",
};

export function OverviewView({ employee, shopName }: { employee: Employee; shopName: string }) {
  const { data: staff } = useStaff(employee.shopId);
  const { data: productSummary } = useProductSummary(employee.shopId);

  const active = staff?.filter((s) => s.status === "active").length ?? 0;
  const invited = staff?.filter((s) => s.status === "invited").length ?? 0;
  const stockValue = productSummary?.inventoryValue ?? 0;

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>{shopName || "Your store"}</h1>
          <p className="muted small">
            Signed in as {employee.name} · {employee.role.replace("_", " ")}
          </p>
        </div>
      </header>

      <div className="stat-row">
        <div className="stat">
          <p className="muted small">Team members</p>
          <p className="stat-value">{staff?.length ?? 0}</p>
        </div>
        <div className="stat">
          <p className="muted small">Active</p>
          <p className="stat-value">{active}</p>
        </div>
        <div className="stat">
          <p className="muted small">Invited</p>
          <p className="stat-value">{invited}</p>
        </div>
        <div className="stat">
          <p className="muted small">Inventory value</p>
          <p className="stat-value">{formatINR(stockValue)}</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Your access</h2>
          <span className="muted tiny">Controlled by your store admin</span>
        </div>
        <div className="chips pad">
          {employee.permissions.map((p) => (
            <span className="chip" key={p}>
              {PERMISSION_LABEL[p]}
            </span>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Team snapshot</h2>
        </div>
        <div className="team-list">
          {(staff ?? []).map((s) => (
            <div className="team-row" key={s.id}>
              <div>
                <p className="strong">{s.name}</p>
                <p className="muted tiny">{s.email}</p>
              </div>
              <span className="muted small">{s.role.replace("_", " ")}</span>
              <span className={`status status-${s.status}`}>{s.status}</span>
            </div>
          ))}
          {!staff?.length && <p className="muted pad">No employees yet.</p>}
        </div>
      </section>
    </div>
  );
}

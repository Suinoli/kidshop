import { useMemo, useState } from "react";
import { useCreateEmployee, useStaff, useUpdateEmployeeStatus } from "@shopkid/api";
import {
  CreateEmployeeInputSchema,
  ROLE_PERMISSIONS,
  type Employee,
  type EmployeeStatus,
  type Permission,
  type StaffRole,
} from "@shopkid/schemas";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";

const ROLES: StaffRole[] = ["cashier", "inventory", "manager", "store_admin"];
const ROLE_LABEL: Record<StaffRole, string> = {
  store_admin: "Store admin",
  manager: "Manager",
  cashier: "Cashier",
  inventory: "Inventory",
};
const PERMISSIONS: Permission[] = [
  "pos.billing",
  "orders.manage",
  "inventory.manage",
  "products.manage",
  "reports.view",
  "staff.manage",
  "settings.manage",
];
const PERMISSION_LABEL: Record<Permission, string> = {
  "pos.billing": "POS billing",
  "orders.manage": "Orders",
  "inventory.manage": "Inventory",
  "products.manage": "Products",
  "reports.view": "Reports",
  "staff.manage": "Staff",
  "settings.manage": "Settings",
};

const EMPTY_FORM = {
  name: "",
  email: "",
  phone: "",
  role: "cashier" as StaffRole,
  permissions: [...ROLE_PERMISSIONS.cashier] as Permission[],
};

export function StaffView({ shopId, canManage }: { shopId: string; canManage: boolean }) {
  const { data: staff, isLoading } = useStaff(shopId);
  const createEmployee = useCreateEmployee();
  const updateStatus = useUpdateEmployeeStatus();
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [flash, setFlash] = useState("");

  const rows = staff ?? [];

  const changeStatus = (employee: Employee, status: EmployeeStatus) => {
    setFlash("");
    updateStatus.mutate(
      { shopId, employeeId: employee.id, status },
      {
        onSuccess: (e) => setFlash(`${e.name} is now ${e.status}.`),
        onError: (err) => setFlash(err.message),
      },
    );
  };

  const columns = useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Employee",
        cell: (info) => (
          <div>
            <p className="strong">{info.getValue<string>()}</p>
            <p className="muted tiny">{info.row.original.email}</p>
          </div>
        ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: (info) => (
          <span className={`role role-${info.getValue<StaffRole>()}`}>
            {ROLE_LABEL[info.getValue<StaffRole>()]}
          </span>
        ),
      },
      {
        id: "permissions",
        header: "Permissions",
        cell: (info) => (
          <div className="perm-chips">
            {info.row.original.permissions.map((p) => (
              <span className="mini-chip" key={p}>
                {PERMISSION_LABEL[p]}
              </span>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: (info) => (
          <span className={`status status-${info.getValue<EmployeeStatus>()}`}>
            {info.getValue<EmployeeStatus>()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: (info) => {
          const e = info.row.original;
          if (e.id === "e1" && shopId === "s1") return <span className="muted tiny">Owner</span>;
          return (
            <div className="row-actions">
              {e.status === "invited" && (
                <button className="btn tiny" onClick={() => changeStatus(e, "active")}>
                  Activate
                </button>
              )}
              {e.status === "active" && (
                <button className="btn tiny ghost" onClick={() => changeStatus(e, "disabled")}>
                  Disable
                </button>
              )}
              {e.status === "disabled" && (
                <button className="btn tiny" onClick={() => changeStatus(e, "active")}>
                  Enable
                </button>
              )}
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shopId, updateStatus.isPending],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError("");
    const parsed = CreateEmployeeInputSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    createEmployee.mutate(
      { shopId, input: parsed.data },
      {
        onSuccess: (e) => {
          setForm(EMPTY_FORM);
          setShowForm(false);
          setFlash(`Invitation created for ${e.name}.`);
        },
        onError: (err) => setFormError(err.message),
      },
    );
  };

  const togglePermission = (p: Permission) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(p)
        ? f.permissions.filter((x) => x !== p)
        : [...f.permissions, p],
    }));
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Staff & access</h1>
          <p className="muted small">
            Add employees to this store and decide what they can access.
          </p>
        </div>
        {canManage && (
          <button className="btn primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Close" : "+ Add employee"}
          </button>
        )}
      </header>

      {flash && <p className="notice success">{flash}</p>}

      {showForm && canManage && (
        <section className="panel form-panel">
          <div className="panel-head">
            <h2>New employee</h2>
            <span className="muted tiny">Added to {shopId.toUpperCase()} · status: invited</span>
          </div>
          <form className="employee-form" onSubmit={submit}>
            <label className="field">
              <span>Full name</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Riya Malhotra"
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="riya@shop.test"
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 90000 00000"
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select
                value={form.role}
                onChange={(e) => {
                  const role = e.target.value as StaffRole;
                  setForm({ ...form, role, permissions: [...ROLE_PERMISSIONS[role]] });
                }}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>

            <div className="field span-2">
              <span>Permissions</span>
              <div className="perm-grid">
                {PERMISSIONS.map((p) => (
                  <label className="perm-check" key={p}>
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(p)}
                      onChange={() => togglePermission(p)}
                    />
                    {PERMISSION_LABEL[p]}
                  </label>
                ))}
              </div>
            </div>

            {formError && <p className="notice error span-2">{formError}</p>}

            <div className="span-2 row-actions">
              <button className="btn primary" type="submit" disabled={createEmployee.isPending}>
                {createEmployee.isPending ? "Creating…" : "Create invitation"}
              </button>
              <button className="btn ghost" type="button" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Employees · {shopId.toUpperCase()}</h2>
          <span className="muted tiny">{rows.length} total</span>
        </div>
        {isLoading ? (
          <p className="muted pad">Loading employees…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((h) => (
                      <th key={h.id} onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {{ asc: " ▲", desc: " ▼" }[h.column.getIsSorted() as string] ?? ""}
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
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

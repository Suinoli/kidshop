import { useMemo, useState } from "react";
import {
  useCreateEmployee,
  useDeleteEmployee,
  useResetEmployeePassword,
  useStaff,
  useUpdateEmployee,
} from "@shopkid/api";
import {
  CreateEmployeeInputSchema,
  ROLE_PERMISSIONS,
  UpdateEmployeeInputSchema,
  type Employee,
  type EmployeeStatus,
  type Permission,
  type StaffRole,
  type UpdateEmployeeInput,
} from "@shopkid/schemas";
import { useAuthStore } from "@shopkid/state";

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
const STATUSES: EmployeeStatus[] = ["active", "invited", "disabled"];

type NewUserForm = {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  permissions: Permission[];
  password: string;
  passcode: string;
};

type EditUserForm = {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  permissions: Permission[];
  status: EmployeeStatus;
  passcode: string;
};

const EMPTY_NEW_USER: NewUserForm = {
  name: "",
  email: "",
  phone: "",
  role: "cashier",
  permissions: [...ROLE_PERMISSIONS.cashier],
  password: "",
  passcode: "",
};

export function UserManagementPanel({ shopId }: { shopId: string }) {
  const me = useAuthStore((s) => s.session?.employee);
  const canManage = Boolean(me?.permissions.includes("staff.manage"));
  const { data: staff, isLoading } = useStaff(shopId, canManage);
  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();
  const resetPassword = useResetEmployeePassword();
  const deleteEmployee = useDeleteEmployee();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewUserForm>(EMPTY_NEW_USER);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [editForm, setEditForm] = useState<EditUserForm | null>(null);
  const [editError, setEditError] = useState("");
  const [resetFor, setResetFor] = useState<Employee | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [flash, setFlash] = useState("");

  const rows = useMemo(
    () => (staff ?? []).slice().sort((a, b) => a.name.localeCompare(b.name)),
    [staff],
  );

  const toggleNewPermission = (permission: Permission) => {
    setForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  };

  const toggleEditPermission = (permission: Permission) => {
    setEditForm((current) =>
      current
        ? {
            ...current,
            permissions: current.permissions.includes(permission)
              ? current.permissions.filter((item) => item !== permission)
              : [...current.permissions, permission],
          }
        : current,
    );
  };

  const submitNewUser = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");
    setFlash("");
    if (form.password.trim().length < 6) {
      setFormError("Password must be at least 6 characters");
      return;
    }
    const parsed = CreateEmployeeInputSchema.safeParse({
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      permissions: form.permissions,
      password: form.password,
      passcode: form.passcode.trim() ? form.passcode.trim() : undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    createEmployee.mutate(
      { shopId, input: parsed.data },
      {
        onSuccess: (employee) => {
          setForm(EMPTY_NEW_USER);
          setShowForm(false);
          setFlash(`User ${employee.name} created.`);
        },
        onError: (error) => setFormError(error.message),
      },
    );
  };

  const openEdit = (employee: Employee) => {
    setEditing(employee);
    setEditError("");
    setEditForm({
      name: employee.name,
      email: employee.email,
      phone: employee.phone,
      role: employee.role,
      permissions: [...employee.permissions],
      status: employee.status,
      passcode: "",
    });
  };

  const submitEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || !editForm) return;
    setEditError("");
    setFlash("");
    const input: UpdateEmployeeInput = {
      name: editForm.name.trim(),
      email: editForm.email.trim(),
      phone: editForm.phone.trim(),
      role: editForm.role,
      permissions: editForm.permissions,
      status: editForm.status,
    };
    if (editForm.passcode.trim()) input.passcode = editForm.passcode.trim();
    const parsed = UpdateEmployeeInputSchema.safeParse(input);
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    updateEmployee.mutate(
      { employeeId: editing.id, input: parsed.data },
      {
        onSuccess: (employee) => {
          setEditing(null);
          setEditForm(null);
          setFlash(`User ${employee.name} updated.`);
        },
        onError: (error) => setEditError(error.message),
      },
    );
  };

  const submitResetPassword = (event: React.FormEvent) => {
    event.preventDefault();
    if (!resetFor) return;
    setResetError("");
    setFlash("");
    if (newPassword.length < 6) {
      setResetError("Password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Passwords do not match");
      return;
    }
    resetPassword.mutate(
      { employeeId: resetFor.id, password: newPassword },
      {
        onSuccess: (employee) => {
          setResetFor(null);
          setNewPassword("");
          setConfirmPassword("");
          setFlash(`Password reset for ${employee.name}.`);
        },
        onError: (error) => setResetError(error.message),
      },
    );
  };

  const handleDelete = (employee: Employee) => {
    setFlash("");
    if (
      !window.confirm(
        `Delete ${employee.name}? This cannot be undone. Their historical sales stay intact.`,
      )
    ) {
      return;
    }
    deleteEmployee.mutate(
      { shopId, employeeId: employee.id },
      {
        onSuccess: () => setFlash(`User ${employee.name} deleted.`),
        onError: (error) => setFlash(error.message),
      },
    );
  };

  if (!canManage) {
    return (
      <section className="panel">
        <div className="panel-head">
          <h2>User management</h2>
        </div>
        <p className="muted pad">
          Your role does not have permission to manage users.
        </p>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>User management</h2>
        <div className="row-actions">
          <span className="muted tiny">{rows.length} user(s)</span>
          <button
            className="btn tiny primary"
            type="button"
            onClick={() => {
              setFormError("");
              setShowForm((value) => !value);
            }}
          >
            {showForm ? "Close" : "+ Add user"}
          </button>
        </div>
      </div>

      <div className="settings-body">
        {flash && <p className="notice success">{flash}</p>}

        {showForm && (
          <form className="user-form" onSubmit={submitNewUser}>
            <div className="modal-grid">
              <label>
                <span>Full name</span>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Riya Malhotra"
                />
              </label>
              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="riya@shop.test"
                />
              </label>
              <label>
                <span>Phone</span>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 90000 00000"
                />
              </label>
              <label>
                <span>Role</span>
                <select
                  value={form.role}
                  onChange={(e) => {
                    const role = e.target.value as StaffRole;
                    setForm({
                      ...form,
                      role,
                      permissions: [...ROLE_PERMISSIONS[role]],
                    });
                  }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  value={form.password}
                  autoComplete="new-password"
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="Min. 6 characters"
                />
              </label>
              <label>
                <span>Screen-lock passcode (optional)</span>
                <input
                  type="password"
                  value={form.passcode}
                  inputMode="numeric"
                  autoComplete="off"
                  onChange={(e) =>
                    setForm({ ...form, passcode: e.target.value })
                  }
                  placeholder="4-8 digits"
                />
              </label>
              <div className="full">
                <span className="muted tiny">Permissions</span>
                <div className="perm-grid">
                  {PERMISSIONS.map((permission) => (
                    <label className="perm-check" key={permission}>
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(permission)}
                        onChange={() => toggleNewPermission(permission)}
                      />
                      {PERMISSION_LABEL[permission]}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {formError && <p className="notice error">{formError}</p>}

            <div className="row-actions">
              <button
                className="btn primary"
                type="submit"
                disabled={createEmployee.isPending}
              >
                {createEmployee.isPending ? "Creating…" : "Create user"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="muted pad">Loading users…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Passcode</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((employee) => {
                  const isSelf = employee.id === me?.id;
                  return (
                    <tr key={employee.id}>
                      <td>
                        <p className="strong">
                          {employee.name}
                          {isSelf && (
                            <span className="badge mint"> You</span>
                          )}
                        </p>
                        <p className="muted tiny">{employee.email}</p>
                      </td>
                      <td>{ROLE_LABEL[employee.role]}</td>
                      <td>
                        <span
                          className={`badge ${
                            employee.status === "active"
                              ? "mint"
                              : employee.status === "disabled"
                                ? "danger"
                                : "draft"
                          }`}
                        >
                          {employee.status}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            employee.hasPasscode ? "mint" : "neutral"
                          }`}
                        >
                          {employee.hasPasscode ? "Set" : "Not set"}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions compact">
                          <button
                            className="btn tiny"
                            type="button"
                            onClick={() => openEdit(employee)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn tiny"
                            type="button"
                            onClick={() => {
                              setResetFor(employee);
                              setNewPassword("");
                              setConfirmPassword("");
                              setResetError("");
                            }}
                          >
                            Reset password
                          </button>
                          {!isSelf && (
                            <button
                              className="btn tiny danger"
                              type="button"
                              disabled={deleteEmployee.isPending}
                              onClick={() => handleDelete(employee)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={5} className="muted center pad">
                      No users yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && editForm && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Edit {editing.name}</h2>
              <button className="link" onClick={() => setEditing(null)}>
                ✕
              </button>
            </div>
            <form className="user-form" onSubmit={submitEdit}>
              <div className="modal-grid">
                <label>
                  <span>Full name</span>
                  <input
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm({ ...editForm, name: e.target.value })
                    }
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) =>
                      setEditForm({ ...editForm, email: e.target.value })
                    }
                  />
                </label>
                <label>
                  <span>Phone</span>
                  <input
                    value={editForm.phone}
                    onChange={(e) =>
                      setEditForm({ ...editForm, phone: e.target.value })
                    }
                  />
                </label>
                <label>
                  <span>Role</span>
                  <select
                    value={editForm.role}
                    onChange={(e) => {
                      const role = e.target.value as StaffRole;
                      setEditForm({
                        ...editForm,
                        role,
                        permissions: [...ROLE_PERMISSIONS[role]],
                      });
                    }}
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Status</span>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        status: e.target.value as EmployeeStatus,
                      })
                    }
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>New passcode (optional)</span>
                  <input
                    type="password"
                    value={editForm.passcode}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Leave blank to keep current"
                    onChange={(e) =>
                      setEditForm({ ...editForm, passcode: e.target.value })
                    }
                  />
                </label>
                <div className="full">
                  <span className="muted tiny">Permissions</span>
                  <div className="perm-grid">
                    {PERMISSIONS.map((permission) => (
                      <label className="perm-check" key={permission}>
                        <input
                          type="checkbox"
                          checked={editForm.permissions.includes(permission)}
                          onChange={() => toggleEditPermission(permission)}
                        />
                        {PERMISSION_LABEL[permission]}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              {editError && <p className="notice error">{editError}</p>}
              <div className="row-actions">
                <button
                  className="btn primary"
                  type="submit"
                  disabled={updateEmployee.isPending}
                >
                  {updateEmployee.isPending ? "Saving…" : "Save changes"}
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetFor && (
        <div className="modal-backdrop" onClick={() => setResetFor(null)}>
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Reset password · {resetFor.name}</h2>
              <button className="link" onClick={() => setResetFor(null)}>
                ✕
              </button>
            </div>
            <form className="user-form" onSubmit={submitResetPassword}>
              <div className="modal-grid">
                <label>
                  <span>New password</span>
                  <input
                    type="password"
                    value={newPassword}
                    autoComplete="new-password"
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                  />
                </label>
                <label>
                  <span>Confirm password</span>
                  <input
                    type="password"
                    value={confirmPassword}
                    autoComplete="new-password"
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </label>
              </div>
              {resetError && <p className="notice error">{resetError}</p>}
              <div className="row-actions">
                <button
                  className="btn primary"
                  type="submit"
                  disabled={resetPassword.isPending}
                >
                  {resetPassword.isPending ? "Saving…" : "Reset password"}
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => setResetFor(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

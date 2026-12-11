import { useState } from "react";
import { useRegisterSeller } from "@shopkid/api";
import { useAuthStore } from "@shopkid/state";
import type { BusinessType } from "@shopkid/schemas";

const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: "store", label: "Single store" },
  { value: "multi_location", label: "Multi-location retailer" },
  { value: "brand", label: "Brand" },
  { value: "combination", label: "Combination" },
];

const EMPTY = {
  businessName: "",
  businessType: "store" as BusinessType,
  ownerName: "",
  contactEmail: "",
  password: "",
  city: "",
  postalCode: "",
};

export function RegisterView({ onBack }: { onBack: () => void }) {
  const setSession = useAuthStore((s) => s.setSession);
  const register = useRegisterSeller();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    register.mutate(
      {
        businessName: form.businessName,
        businessType: form.businessType,
        ownerName: form.ownerName,
        contactEmail: form.contactEmail,
        password: form.password,
        city: form.city,
        postalCode: form.postalCode,
      },
      {
        onSuccess: (session) => setSession(session),
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="brand-mark">S</span>
          <div>
            <p className="side-name">ShopKid</p>
            <p className="side-sub">Create a seller account</p>
          </div>
        </div>

        <h1 className="login-title">Onboard your store</h1>
        <p className="muted small">Set up your business and owner login. You can add warehouses next.</p>

        <label className="field">
          <span>Business name</span>
          <input
            value={form.businessName}
            onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
            required
          />
        </label>
        <label className="field">
          <span>Business type</span>
          <select
            value={form.businessType}
            onChange={(e) => setForm((f) => ({ ...f, businessType: e.target.value as BusinessType }))}
          >
            {BUSINESS_TYPES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Owner name</span>
          <input
            value={form.ownerName}
            onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
            required
          />
        </label>
        <label className="field">
          <span>Owner email (login)</span>
          <input
            type="email"
            value={form.contactEmail}
            autoComplete="username"
            onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={form.password}
            autoComplete="new-password"
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            minLength={6}
            required
          />
        </label>
        <label className="field">
          <span>City</span>
          <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        </label>
        <label className="field">
          <span>Pincode</span>
          <input
            value={form.postalCode}
            onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
          />
        </label>

        {error && <p className="notice error">{error}</p>}
        {register.isError && !error && <p className="notice error">{register.error?.message}</p>}

        <button className="btn primary block" type="submit" disabled={register.isPending}>
          {register.isPending ? "Creating…" : "Create seller account"}
        </button>

        <button type="button" className="btn tiny ghost block" onClick={onBack}>
          ← Back to sign in
        </button>
      </form>
    </div>
  );
}

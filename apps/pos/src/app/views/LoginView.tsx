import { useState } from "react";
import { useLogin } from "@shopkid/api";
import { useAuthStore } from "@shopkid/state";

const DEMO = [
  { email: "admin@s1.shopkid.test", label: "Store admin · S1" },
  { email: "cashier@s1.shopkid.test", label: "Cashier · S1" },
  { email: "admin@s2.shopkid.test", label: "Store admin · S2" },
];

export function LoginView() {
  const setSession = useAuthStore((s) => s.setSession);
  const login = useLogin();
  const [email, setEmail] = useState("admin@s1.shopkid.test");
  const [password, setPassword] = useState("demo1234");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    login.mutate({ email, password }, { onSuccess: (session) => setSession(session) });
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="brand-mark">S</span>
          <div>
            <p className="brand-name">ShopKid</p>
            <p className="brand-sub">POS sign in</p>
          </div>
        </div>

        <h1 className="login-title">Store employee login</h1>
        <p className="muted small">
          Billing and cross-store actions use your store's permissions.
        </p>

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={email}
            autoComplete="username"
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {login.isError && <p className="notice error">{login.error?.message}</p>}

        <button className="btn primary block" type="submit" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </button>

        <div className="demo-box">
          <p className="demo-title">Demo accounts · password demo1234</p>
          {DEMO.map((account) => (
            <button
              key={account.email}
              type="button"
              className="demo-row"
              onClick={() => {
                setEmail(account.email);
                setPassword("demo1234");
              }}
            >
              <span>{account.label}</span>
              <span className="muted tiny">{account.email}</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}

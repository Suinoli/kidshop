import { useState } from "react";
import { useLogin } from "@shopkid/api";
import { useAuthStore } from "@shopkid/state";
import { RegisterView } from "./RegisterView";

const DEMO = [
  { email: "admin@s1.shopkid.test", label: "Store admin · S1" },
  { email: "cashier@s1.shopkid.test", label: "Cashier · S1 (no staff access)" },
  { email: "admin@s2.shopkid.test", label: "Store admin · S2" },
];

export function LoginView() {
  const setSession = useAuthStore((s) => s.setSession);
  const login = useLogin();
  const [email, setEmail] = useState("admin@s1.shopkid.test");
  const [password, setPassword] = useState("demo1234");
  const [showRegister, setShowRegister] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { email, password },
      { onSuccess: (session) => setSession(session) },
    );
  };

  if (showRegister) {
    return <RegisterView onBack={() => setShowRegister(false)} />;
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="brand-mark">S</span>
          <div>
            <p className="side-name">ShopKid</p>
            <p className="side-sub">Store employee sign in</p>
          </div>
        </div>

        <h1 className="login-title">Welcome back</h1>
        <p className="muted small">Sign in with your store employee account.</p>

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
          {DEMO.map((d) => (
            <button
              key={d.email}
              type="button"
              className="demo-row"
              onClick={() => {
                setEmail(d.email);
                setPassword("demo1234");
              }}
            >
              <span>{d.label}</span>
              <span className="muted tiny">{d.email}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn tiny ghost block"
          onClick={() => setShowRegister(true)}
        >
          Create a new seller account →
        </button>
      </form>
    </div>
  );
}

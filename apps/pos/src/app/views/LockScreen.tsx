import { useState } from "react";
import { useUnlockPos } from "@shopkid/api";
import { useAuthStore } from "@shopkid/state";

export function LockScreen() {
  const session = useAuthStore((s) => s.session);
  const unlock = useAuthStore((s) => s.unlock);
  const clear = useAuthStore((s) => s.clear);
  const verify = useUnlockPos();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const code = passcode.trim();
    if (!code) {
      setError("Enter your passcode");
      return;
    }
    verify.mutate(code, {
      onSuccess: (ok) => {
        if (ok) {
          setPasscode("");
          unlock();
        } else {
          setError("Incorrect passcode. Try again.");
        }
      },
      onError: (err) => setError(err.message),
    });
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="brand-mark">🔒</span>
          <div>
            <p className="brand-name">ShopKid POS</p>
            <p className="brand-sub">Screen locked</p>
          </div>
        </div>

        <h1 className="login-title">Unlock to continue billing</h1>
        <p className="muted small">
          Signed in as <strong>{session?.employee.name ?? "Employee"}</strong>.
          Enter your passcode to unlock the screen. If you haven't set a
          passcode yet, use your account password.
        </p>

        <label className="field">
          <span>Passcode</span>
          <input
            type="password"
            value={passcode}
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            placeholder="••••"
            onChange={(e) => setPasscode(e.target.value)}
            required
          />
        </label>

        {error && <p className="notice error">{error}</p>}

        <button
          className="btn primary block"
          type="submit"
          disabled={verify.isPending}
        >
          {verify.isPending ? "Unlocking…" : "Unlock"}
        </button>

        <button
          className="btn block"
          type="button"
          onClick={clear}
        >
          Sign out instead
        </button>
      </form>
    </div>
  );
}

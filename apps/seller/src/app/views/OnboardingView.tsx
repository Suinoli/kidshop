import { useEffect, useState } from "react";
import {
  useCreateSellerLocation,
  useSellerMe,
  useUpdatePayout,
  useUpdateSellerProfile,
} from "@shopkid/api";
import type { BusinessType } from "@shopkid/schemas";

const BUSINESS_TYPES: { value: BusinessType; label: string }[] = [
  { value: "store", label: "Single store" },
  { value: "multi_location", label: "Multi-location retailer" },
  { value: "brand", label: "Brand" },
  { value: "combination", label: "Combination" },
];

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "UTC"];

const EMPTY_PROFILE = {
  businessName: "",
  businessType: "store" as BusinessType,
  contactEmail: "",
  contactPhone: "",
  legalEntityId: "",
  description: "",
};

const EMPTY_LOCATION = {
  name: "",
  city: "",
  state: "",
  postalCode: "",
  timezone: "Asia/Kolkata",
};

const EMPTY_PAYOUT = {
  method: "bank" as "bank" | "upi",
  accountName: "",
  accountNumber: "",
  ifsc: "",
  upiId: "",
  gstin: "",
};

export function OnboardingView({ canManage }: { canManage: boolean }) {
  const { data: me, isLoading, isError, error } = useSellerMe();
  const saveProfile = useUpdateSellerProfile();
  const addLocation = useCreateSellerLocation();
  const savePayout = useUpdatePayout();

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [location, setLocation] = useState(EMPTY_LOCATION);
  const [payout, setPayout] = useState(EMPTY_PAYOUT);
  const [flash, setFlash] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (me?.profile) {
      setProfile({
        businessName: me.profile.businessName,
        businessType: me.profile.businessType,
        contactEmail: me.profile.contactEmail,
        contactPhone: me.profile.contactPhone,
        legalEntityId: me.profile.legalEntityId ?? "",
        description: me.profile.description,
      });
    }
  }, [me?.profile]);

  useEffect(() => {
    if (me?.payout) {
      setPayout({
        method: me.payout.method,
        accountName: me.payout.accountName,
        accountNumber: "",
        ifsc: me.payout.ifsc,
        upiId: me.payout.upiId,
        gstin: me.payout.gstin,
      });
    }
  }, [me?.payout]);

  if (isLoading) {
    return <p className="pad muted">Loading your onboarding…</p>;
  }
  if (isError || !me) {
    return (
      <div className="view">
        <p className="notice error">{error?.message ?? "Could not load onboarding."}</p>
      </div>
    );
  }

  const { onboarding, locations } = me;

  const submitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash("");
    setFormError("");
    saveProfile.mutate(
      {
        businessName: profile.businessName,
        businessType: profile.businessType,
        contactEmail: profile.contactEmail,
        contactPhone: profile.contactPhone,
        legalEntityId: profile.legalEntityId || null,
        description: profile.description,
      },
      {
        onSuccess: () => setFlash("Business profile saved."),
        onError: (err) => setFormError(err.message),
      },
    );
  };

  const submitLocation = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash("");
    setFormError("");
    addLocation.mutate(
      {
        name: location.name,
        city: location.city,
        state: location.state,
        postalCode: location.postalCode,
        timezone: location.timezone,
      },
      {
        onSuccess: (loc) => {
          setFlash(`Location “${loc.name}” added.`);
          setLocation(EMPTY_LOCATION);
        },
        onError: (err) => setFormError(err.message),
      },
    );
  };

  const submitPayout = (e: React.FormEvent) => {
    e.preventDefault();
    setFlash("");
    setFormError("");
    savePayout.mutate(
      {
        method: payout.method,
        accountName: payout.accountName,
        accountNumber: payout.accountNumber,
        ifsc: payout.ifsc,
        upiId: payout.upiId,
        gstin: payout.gstin,
      },
      {
        onSuccess: () => {
          setFlash("Payout details saved.");
          setPayout((p) => ({ ...p, accountNumber: "" }));
        },
        onError: (err) => setFormError(err.message),
      },
    );
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Onboarding & workspace</h1>
          <p className="muted small">
            {canManage ? "Complete these steps to go live." : "Read-only — ask your store admin to make changes."}
          </p>
        </div>
      </header>

      {flash && <p className="notice success">{flash}</p>}
      {formError && <p className="notice error">{formError}</p>}

      <section className="panel">
        <div className="panel-head">
          <h2>Progress</h2>
          <span className="muted tiny">
            {onboarding.completed}/{onboarding.total} complete · {onboarding.percent}%
          </span>
        </div>
        <div className="progress" aria-label={`${onboarding.percent}% complete`}>
          <div className="progress-bar" style={{ width: `${onboarding.percent}%` }} />
        </div>
        <div className="step-list pad">
          {onboarding.tasks.map((task) => (
            <div className="step-row" key={task.key}>
              <span className={`step-dot step-${task.status}`} aria-hidden>
                {task.status === "done" ? "✓" : task.status === "blocked" ? "!" : "•"}
              </span>
              <span className="strong">{task.label}</span>
              <span className={`status status-${task.status === "done" ? "active" : task.status === "blocked" ? "disabled" : "invited"}`}>
                {task.status}
              </span>
              {task.blockedReason && <span className="muted tiny">{task.blockedReason}</span>}
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Business profile</h2>
          {me.profile && <span className="status status-active">saved</span>}
        </div>
        <form className="employee-form pad" onSubmit={submitProfile}>
          <label className="field">
            <span>Business name</span>
            <input
              value={profile.businessName}
              onChange={(e) => setProfile((p) => ({ ...p, businessName: e.target.value }))}
              required
              disabled={!canManage}
            />
          </label>
          <label className="field">
            <span>Business type</span>
            <select
              value={profile.businessType}
              onChange={(e) =>
                setProfile((p) => ({ ...p, businessType: e.target.value as BusinessType }))
              }
              disabled={!canManage}
            >
              {BUSINESS_TYPES.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Contact email</span>
            <input
              type="email"
              value={profile.contactEmail}
              onChange={(e) => setProfile((p) => ({ ...p, contactEmail: e.target.value }))}
              required
              disabled={!canManage}
            />
          </label>
          <label className="field">
            <span>Contact phone</span>
            <input
              value={profile.contactPhone}
              onChange={(e) => setProfile((p) => ({ ...p, contactPhone: e.target.value }))}
              disabled={!canManage}
            />
          </label>
          <label className="field">
            <span>Legal entity / GSTIN (optional)</span>
            <input
              value={profile.legalEntityId}
              onChange={(e) => setProfile((p) => ({ ...p, legalEntityId: e.target.value }))}
              disabled={!canManage}
            />
          </label>
          <label className="field span-2">
            <span>About your business</span>
            <textarea
              rows={3}
              value={profile.description}
              onChange={(e) => setProfile((p) => ({ ...p, description: e.target.value }))}
              disabled={!canManage}
            />
          </label>
          {canManage && (
            <div className="span-2">
              <button className="btn primary" type="submit" disabled={saveProfile.isPending}>
                {saveProfile.isPending ? "Saving…" : "Save profile"}
              </button>
            </div>
          )}
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Locations</h2>
          <span className="muted tiny">{locations.length} location(s)</span>
        </div>
        <div className="team-list">
          {locations.map((loc) => (
            <div className="team-row" key={loc.id}>
              <div>
                <p className="strong">{loc.name}</p>
                <p className="muted tiny">
                  {[loc.city, loc.state, loc.postalCode].filter(Boolean).join(", ") || "No address"}
                </p>
              </div>
              <span className="muted small">{loc.timezone}</span>
              <span className={`status status-${loc.isActive ? "active" : "disabled"}`}>
                {loc.isActive ? "active" : "inactive"}
              </span>
            </div>
          ))}
          {!locations.length && <p className="muted pad">No locations yet.</p>}
        </div>
        {canManage && (
          <form className="employee-form pad" onSubmit={submitLocation}>
            <label className="field">
              <span>Location name</span>
              <input
                value={location.name}
                onChange={(e) => setLocation((l) => ({ ...l, name: e.target.value }))}
                placeholder="e.g. Khar Outlet"
                required
              />
            </label>
            <label className="field">
              <span>City</span>
              <input
                value={location.city}
                onChange={(e) => setLocation((l) => ({ ...l, city: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>State</span>
              <input
                value={location.state}
                onChange={(e) => setLocation((l) => ({ ...l, state: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Postal code</span>
              <input
                value={location.postalCode}
                onChange={(e) => setLocation((l) => ({ ...l, postalCode: e.target.value }))}
                required
              />
            </label>
            <label className="field">
              <span>Timezone</span>
              <input
                list="tz-list"
                value={location.timezone}
                onChange={(e) => setLocation((l) => ({ ...l, timezone: e.target.value }))}
              />
              <datalist id="tz-list">
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
            </label>
            <div className="span-2">
              <button className="btn primary" type="submit" disabled={addLocation.isPending}>
                {addLocation.isPending ? "Adding…" : "Add location"}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Payout & tax</h2>
          {me.payout && (
            <span className="muted tiny">{me.payout.verificationStatus}</span>
          )}
        </div>
        <form className="employee-form pad" onSubmit={submitPayout}>
          <label className="field">
            <span>Method</span>
            <select
              value={payout.method}
              onChange={(e) => setPayout((p) => ({ ...p, method: e.target.value as "bank" | "upi" }))}
              disabled={!canManage}
            >
              <option value="bank">Bank transfer</option>
              <option value="upi">UPI</option>
            </select>
          </label>
          <label className="field">
            <span>Account holder</span>
            <input
              value={payout.accountName}
              onChange={(e) => setPayout((p) => ({ ...p, accountName: e.target.value }))}
              disabled={!canManage}
            />
          </label>
          {payout.method === "bank" ? (
            <>
              <label className="field">
                <span>Account number</span>
                <input
                  inputMode="numeric"
                  value={payout.accountNumber}
                  onChange={(e) => setPayout((p) => ({ ...p, accountNumber: e.target.value }))}
                  placeholder={me.payout?.accountNumberMasked || "Enter account number"}
                  disabled={!canManage}
                />
              </label>
              <label className="field">
                <span>IFSC</span>
                <input
                  value={payout.ifsc}
                  onChange={(e) => setPayout((p) => ({ ...p, ifsc: e.target.value }))}
                  disabled={!canManage}
                />
              </label>
            </>
          ) : (
            <label className="field span-2">
              <span>UPI ID</span>
              <input
                value={payout.upiId}
                onChange={(e) => setPayout((p) => ({ ...p, upiId: e.target.value }))}
                placeholder="name@bank"
                disabled={!canManage}
              />
            </label>
          )}
          <label className="field">
            <span>GSTIN (optional)</span>
            <input
              value={payout.gstin}
              onChange={(e) => setPayout((p) => ({ ...p, gstin: e.target.value }))}
              disabled={!canManage}
            />
          </label>
          {me.payout?.accountNumberMasked && (
            <p className="muted tiny span-2">On file: {me.payout.accountNumberMasked}</p>
          )}
          {canManage && (
            <div className="span-2">
              <button className="btn primary" type="submit" disabled={savePayout.isPending}>
                {savePayout.isPending ? "Saving…" : "Save payout details"}
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  useMarketingSettings,
  useRebuyPredictions,
  useRunMarketingDue,
  useSaveMarketingSettings,
  useSendRebuyReminder,
} from "@shopkid/api";
import type { RebuyPrediction } from "@shopkid/schemas";

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function isDue(dueDate: string) {
  return dueDate.slice(0, 10) <= todayIso();
}

function scheduledIso(dueDate: string) {
  const [year, month, day] = dueDate.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day, 9, 0, 0).toISOString();
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  upcoming: { label: "Upcoming", className: "badge" },
  first_due: { label: "1st reminder due", className: "badge danger" },
  first_sent: { label: "1st sent", className: "badge" },
  first_scheduled: { label: "1st scheduled", className: "badge draft" },
  second_due: { label: "2nd reminder due", className: "badge danger" },
  second_scheduled: { label: "2nd scheduled", className: "badge draft" },
  second_sent: { label: "Both sent", className: "badge mint" },
};

export function RebuyRadarTab({ shopId }: { shopId: string }) {
  const { data: settings } = useMarketingSettings(shopId);
  const saveSettings = useSaveMarketingSettings();
  const [windowDays, setWindowDays] = useState(120);
  const [q, setQ] = useState("");
  const { data: predictions, isLoading } = useRebuyPredictions(shopId, windowDays, q);
  const sendReminder = useSendRebuyReminder();
  const runDue = useRunMarketingDue();

  const [recurrenceDays, setRecurrenceDays] = useState(365);
  const [firstLeadDays, setFirstLeadDays] = useState(25);
  const [secondLeadDays, setSecondLeadDays] = useState(14);
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [template, setTemplate] = useState("");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setRecurrenceDays(settings.rebuyRecurrenceDays);
    setFirstLeadDays(settings.rebuyFirstLeadDays);
    setSecondLeadDays(settings.rebuySecondLeadDays);
    setChannel(settings.rebuyDefaultChannel === "sms" ? "sms" : "whatsapp");
    setTemplate(settings.rebuyMessageTemplate);
  }, [settings]);

  const saveSettingsHandler = () => {
    setMessage(null);
    saveSettings.mutate(
      {
        shopId,
        input: {
          rebuyRecurrenceDays: recurrenceDays,
          rebuyFirstLeadDays: firstLeadDays,
          rebuySecondLeadDays: secondLeadDays,
          rebuyDefaultChannel: channel,
          rebuyMessageTemplate: template,
        },
      },
      {
        onSuccess: () => setMessage({ kind: "success", text: "Rebuy Radar settings saved" }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const sendStage = async (p: RebuyPrediction, stage: "first" | "second") => {
    const due = stage === "first" ? p.firstDueDate : p.secondDueDate;
    const scheduledFor = isDue(due) ? null : scheduledIso(due);
    setMessage(null);
    try {
      const result = await sendReminder.mutateAsync({
        shopId,
        input: {
          customerId: p.customerId,
          productKey: p.productKey,
          predictedDate: p.predictedDate,
          stage,
          scheduledFor,
        },
      });
      setMessage({
        kind: result.ok ? "success" : "error",
        text: result.ok
          ? result.status === "scheduled"
            ? `${p.customerName}: ${stage} reminder scheduled for ${fmtDate(due)}`
            : `${p.customerName}: ${stage} reminder sent`
          : `${p.customerName}: ${result.error ?? "send failed"}`,
      });
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "send failed",
      });
    }
  };

  const scheduleBoth = async (p: RebuyPrediction) => {
    const stages: ("first" | "second")[] = [];
    if (!p.firstSentAt && !p.firstScheduledFor) stages.push("first");
    if (!p.secondSentAt && !p.secondScheduledFor) stages.push("second");
    if (!stages.length) return;
    setMessage(null);
    try {
      for (const stage of stages) {
        const due = stage === "first" ? p.firstDueDate : p.secondDueDate;
        await sendReminder.mutateAsync({
          shopId,
          input: {
            customerId: p.customerId,
            productKey: p.productKey,
            predictedDate: p.predictedDate,
            stage,
            scheduledFor: isDue(due) ? null : scheduledIso(due),
          },
        });
      }
      setMessage({
        kind: "success",
        text: `${p.customerName}: reminders queued for ${stages.join(" & ")}`,
      });
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "schedule failed",
      });
    }
  };

  const runDueNow = () => {
    setMessage(null);
    runDue.mutate(
      { shopId },
      {
        onSuccess: (result) =>
          setMessage({
            kind: "success",
            text: `Dispatched ${result.campaigns} campaign(s) and ${result.reminders} reminder(s)`,
          }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const rows = predictions ?? [];

  return (
    <div className="marketing-tab-body">
      <div className="marketing-card">
        <div className="marketing-card-head">
          <div>
            <h3>Rebuy Radar · predict repeat purchases</h3>
            <p className="muted tiny">
              Example: a birthday dress bought on 25 Dec is predicted again next 25 Dec.
              The 1st reminder is due {firstLeadDays} days before, the 2nd {secondLeadDays} days
              before. Placeholders: <code>{"{customer_name}"}</code>,{" "}
              <code>{"{product_name}"}</code>, <code>{"{predicted_date}"}</code>.
            </p>
          </div>
          <button
            className="btn tiny"
            type="button"
            disabled={runDue.isPending}
            onClick={runDueNow}
          >
            {runDue.isPending ? "Running…" : "Run due now"}
          </button>
        </div>
        <div className="modal-grid">
          <label>
            <span>Repeat cycle (days)</span>
            <input
              type="number"
              min={7}
              max={1825}
              value={recurrenceDays}
              onChange={(e) => setRecurrenceDays(Number(e.target.value) || 365)}
            />
          </label>
          <label>
            <span>1st reminder lead (days before)</span>
            <input
              type="number"
              min={0}
              max={180}
              value={firstLeadDays}
              onChange={(e) => setFirstLeadDays(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            <span>2nd reminder lead (days before)</span>
            <input
              type="number"
              min={0}
              max={180}
              value={secondLeadDays}
              onChange={(e) => setSecondLeadDays(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            <span>Default channel</span>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value === "sms" ? "sms" : "whatsapp")}
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
            </select>
          </label>
          <label className="full">
            <span>Reminder message template</span>
            <textarea
              rows={2}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            />
          </label>
        </div>
        <div className="row-actions">
          <button
            className="btn primary tiny"
            type="button"
            disabled={saveSettings.isPending}
            onClick={saveSettingsHandler}
          >
            {saveSettings.isPending ? "Saving…" : "Save settings"}
          </button>
        </div>
      </div>

      {message && <p className={`notice ${message.kind}`}>{message.text}</p>}

      <div className="marketing-toolbar">
        <input
          className="search compact"
          placeholder="Search customer, phone or product…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <label className="inline-field">
          <span className="muted tiny">Window</span>
          <select
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value) || 120)}
          >
            <option value={60}>Next 60 days</option>
            <option value={120}>Next 120 days</option>
            <option value={180}>Next 180 days</option>
            <option value={365}>Next 365 days</option>
          </select>
        </label>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Product</th>
              <th>Last purchase</th>
              <th>Predicted next</th>
              <th>1st reminder</th>
              <th>2nd reminder</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={8} className="muted pad">
                  Analysing past sales…
                </td>
              </tr>
            )}
            {!isLoading &&
              rows.map((p) => {
                const meta = STATUS_META[p.status] ?? {
                  label: p.status,
                  className: "badge",
                };
                const canFirst = !p.firstSentAt && !p.firstScheduledFor;
                const canSecond = !p.secondSentAt && !p.secondScheduledFor;
                return (
                  <tr key={`${p.customerId}-${p.productKey}-${p.predictedDate}`}>
                    <td>
                      <p className="strong">{p.customerName || "—"}</p>
                      <p className="muted tiny">{p.phone || "No phone"}</p>
                    </td>
                    <td>{p.productName || "Custom item"}</td>
                    <td className="muted">{fmtDate(p.lastPurchaseDate)}</td>
                    <td>
                      <span className="strong">{fmtDate(p.predictedDate)}</span>
                      <p className="muted tiny">
                        {p.daysUntil >= 0
                          ? `in ${p.daysUntil} day(s)`
                          : `${Math.abs(p.daysUntil)} day(s) ago`}
                      </p>
                    </td>
                    <td className="tiny">
                      {p.firstSentAt
                        ? `Sent ${fmtDate(p.firstSentAt)}`
                        : p.firstScheduledFor
                          ? `Scheduled ${fmtDateTime(p.firstScheduledFor)}`
                          : `Due ${fmtDate(p.firstDueDate)}`}
                    </td>
                    <td className="tiny">
                      {p.secondSentAt
                        ? `Sent ${fmtDate(p.secondSentAt)}`
                        : p.secondScheduledFor
                          ? `Scheduled ${fmtDateTime(p.secondScheduledFor)}`
                          : `Due ${fmtDate(p.secondDueDate)}`}
                    </td>
                    <td>
                      <span className={meta.className}>{meta.label}</span>
                    </td>
                    <td>
                      <div className="row-actions compact">
                        {canFirst && (
                          <button
                            className="btn tiny"
                            type="button"
                            disabled={sendReminder.isPending}
                            title={`1st reminder window: ${fmtDate(p.firstDueDate)}`}
                            onClick={() => sendStage(p, "first")}
                          >
                            {isDue(p.firstDueDate) ? "Send 1st" : `Schedule 1st`}
                          </button>
                        )}
                        {canSecond && (
                          <button
                            className="btn tiny"
                            type="button"
                            disabled={sendReminder.isPending}
                            title={`2nd reminder window: ${fmtDate(p.secondDueDate)}`}
                            onClick={() => sendStage(p, "second")}
                          >
                            {isDue(p.secondDueDate) ? "Send 2nd" : `Schedule 2nd`}
                          </button>
                        )}
                        {(canFirst || canSecond) && (
                          <button
                            className="btn tiny primary"
                            type="button"
                            disabled={sendReminder.isPending}
                            onClick={() => scheduleBoth(p)}
                          >
                            Schedule both
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            {!isLoading && !rows.length && (
              <tr>
                <td colSpan={8} className="muted center pad">
                  No repeat-purchase predictions in this window yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

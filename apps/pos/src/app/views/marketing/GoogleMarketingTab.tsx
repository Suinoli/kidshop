import { useEffect, useState } from "react";
import {
  useGoogleReviews,
  useMarketingSettings,
  useSaveMarketingSettings,
  useSendGoogleReviews,
  useUpdateGoogleReview,
} from "@shopkid/api";

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  requested: "Requested",
  done: "Done",
  skipped: "Skipped",
};

function statusClass(status: string) {
  if (status === "done") return "badge mint";
  if (status === "requested") return "badge";
  if (status === "skipped") return "badge draft";
  return "badge danger";
}

export function GoogleMarketingTab({ shopId }: { shopId: string }) {
  const { data: settings } = useMarketingSettings(shopId);
  const saveSettings = useSaveMarketingSettings();
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const { data: reviews, isLoading } = useGoogleReviews(shopId, statusFilter, q);
  const updateReview = useUpdateGoogleReview();
  const sendReviews = useSendGoogleReviews();

  const [link, setLink] = useState("");
  const [channel, setChannel] = useState<"whatsapp" | "sms">("whatsapp");
  const [template, setTemplate] = useState("");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setLink(settings.googleReviewLink);
    setChannel(settings.googleDefaultChannel === "sms" ? "sms" : "whatsapp");
    setTemplate(settings.googleMessageTemplate);
  }, [settings]);

  const saveSettingsHandler = () => {
    setMessage(null);
    saveSettings.mutate(
      {
        shopId,
        input: {
          googleReviewLink: link.trim(),
          googleDefaultChannel: channel,
          googleMessageTemplate: template,
        },
      },
      {
        onSuccess: () => setMessage({ kind: "success", text: "Google review settings saved" }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const list = reviews ?? [];
  const counts = list.reduce<Record<string, number>>((acc, review) => {
    acc[review.status] = (acc[review.status] ?? 0) + 1;
    return acc;
  }, {});
  const pendingCount = list.filter((review) => review.status === "pending").length;

  const setStatus = (
    saleId: number,
    status: "pending" | "requested" | "done" | "skipped",
  ) => {
    setMessage(null);
    updateReview.mutate(
      { shopId, saleId, status },
      {
        onSuccess: () => setMessage({ kind: "success", text: "Review status updated" }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const sendPending = () => {
    setMessage(null);
    sendReviews.mutate(
      { shopId, input: {} },
      {
        onSuccess: (result) =>
          setMessage({
            kind: "success",
            text: `Review requests: sent ${result.sent}, failed ${result.failed}, skipped ${result.skipped}`,
          }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  return (
    <div className="marketing-tab-body">
      <div className="marketing-card">
        <div className="marketing-card-head">
          <div>
            <h3>Google review link &amp; message</h3>
            <p className="muted tiny">
              Placeholders: <code>{"{customer_name}"}</code>, <code>{"{review_link}"}</code>. Customers
              already marked <strong>Done</strong> are skipped automatically.
            </p>
          </div>
        </div>
        <div className="modal-grid">
          <label>
            <span>Google review link</span>
            <input
              placeholder="https://g.page/r/…/review"
              value={link}
              onChange={(e) => setLink(e.target.value)}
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
            <span>Message template</span>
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

      <div className="marketing-stats">
        <span className="badge danger">Pending {counts.pending ?? 0}</span>
        <span className="badge">Requested {counts.requested ?? 0}</span>
        <span className="badge mint">Done {counts.done ?? 0}</span>
        <span className="badge draft">Skipped {counts.skipped ?? 0}</span>
      </div>

      <div className="marketing-toolbar">
        <select
          className="search compact"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="requested">Requested</option>
          <option value="done">Done</option>
          <option value="skipped">Skipped</option>
        </select>
        <input
          className="search compact"
          placeholder="Search customer, phone or invoice…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          className="btn tiny primary"
          type="button"
          disabled={sendReviews.isPending || pendingCount === 0}
          onClick={sendPending}
        >
          {sendReviews.isPending
            ? "Sending…"
            : `Send review requests to ${pendingCount} pending`}
        </button>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Invoice</th>
              <th>Sale date</th>
              <th className="right">Amount</th>
              <th>Review status</th>
              <th>Requested</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={7} className="muted pad">
                  Loading review requests…
                </td>
              </tr>
            )}
            {!isLoading &&
              list.map((review) => (
                <tr key={review.saleId}>
                  <td>
                    <p className="strong">{review.customerName || "—"}</p>
                    <p className="muted tiny">{review.customerPhone || "No phone"}</p>
                  </td>
                  <td className="strong">{review.reference}</td>
                  <td className="muted">{fmtDate(review.saleDate)}</td>
                  <td className="right">₹{Math.round(review.total).toLocaleString("en-IN")}</td>
                  <td>
                    <span className={statusClass(review.status)}>
                      {STATUS_LABEL[review.status] ?? review.status}
                    </span>
                    {review.markedAt && (
                      <p className="muted tiny">Marked {fmtDate(review.markedAt)}</p>
                    )}
                  </td>
                  <td className="muted tiny">{fmtDate(review.requestedAt)}</td>
                  <td>
                    <div className="row-actions compact">
                      {review.status !== "done" && (
                        <button
                          className="btn tiny primary"
                          type="button"
                          disabled={updateReview.isPending}
                          onClick={() => setStatus(review.saleId, "done")}
                        >
                          Mark done
                        </button>
                      )}
                      {review.status === "done" && (
                        <button
                          className="btn tiny"
                          type="button"
                          disabled={updateReview.isPending}
                          onClick={() => setStatus(review.saleId, "pending")}
                        >
                          Mark pending
                        </button>
                      )}
                      {review.status !== "skipped" && review.status !== "done" && (
                        <button
                          className="btn tiny"
                          type="button"
                          disabled={updateReview.isPending}
                          onClick={() => setStatus(review.saleId, "skipped")}
                        >
                          Skip
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            {!isLoading && !list.length && (
              <tr>
                <td colSpan={7} className="muted center pad">
                  No post-sale review requests yet. Completed sales with a customer appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

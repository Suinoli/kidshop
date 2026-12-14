import { useEffect, useState } from "react";
import {
  useChannelHealth,
  useChannelListings,
  useChannels,
  useChannelSyncLogs,
  useDisconnectChannel,
  usePublishChannelListing,
  useResyncChannel,
  useSaveChannelConnection,
  useUnpublishChannelListing,
  type ChannelOverview,
} from "@shopkid/api";

const STATUS_CLASS: Record<string, string> = {
  connected: "status-active",
  published: "status-active",
  disconnected: "status-disabled",
  draft: "status-invited",
  error: "status-disabled",
  failed: "status-disabled",
  ok: "status-active",
};

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function ChannelCard({
  info,
  canManage,
  onFlash,
  onError,
}: {
  info: ChannelOverview;
  canManage: boolean;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [accountRef, setAccountRef] = useState(info.connection?.accountRef ?? "");
  const [autoPublish, setAutoPublish] = useState(
    info.connection?.autoPublish ?? false,
  );
  const save = useSaveChannelConnection();
  const disconnect = useDisconnectChannel();
  const health = useChannelHealth();
  const resync = useResyncChannel();

  useEffect(() => {
    setAccountRef(info.connection?.accountRef ?? "");
    setAutoPublish(info.connection?.autoPublish ?? false);
  }, [info.connection?.accountRef, info.connection?.autoPublish]);

  const disabled = !info.enabled;
  const status = info.connection?.status ?? "disconnected";
  const busy = save.isPending || disconnect.isPending || health.isPending;

  return (
    <div className={`channel-card ${disabled ? "is-locked" : ""}`}>
      <div className="channel-head">
        <div>
          <p className="strong">{info.label}</p>
          <p className="muted tiny">
            {disabled
              ? "Awaiting partner API approval"
              : info.connection?.lastError || "Ready to connect"}
          </p>
        </div>
        <span className={`status ${STATUS_CLASS[status] ?? "status-disabled"}`}>
          {status}
        </span>
      </div>

      <label className="field">
        <span>Seller account reference</span>
        <input
          value={accountRef}
          placeholder={disabled ? "Locked" : "e.g. AMZ-SELLER-9041"}
          disabled={disabled || !canManage}
          onChange={(e) => setAccountRef(e.target.value)}
        />
      </label>

      <label className="inline-check">
        <input
          type="checkbox"
          checked={autoPublish}
          disabled={disabled || !canManage}
          onChange={(e) => setAutoPublish(e.target.checked)}
        />
        <span>Auto-publish new listings</span>
      </label>

      <p className="muted tiny">
        Last sync: {fmtDate(info.connection?.lastSyncAt ?? null)}
      </p>

      {canManage && !disabled && (
        <div className="channel-actions">
          <button
            className="btn tiny primary"
            type="button"
            disabled={busy}
            onClick={() => {
              onFlash("");
              onError("");
              save.mutate(
                { channel: info.channel, input: { accountRef, autoPublish } },
                {
                  onSuccess: () => onFlash(`${info.label} connection saved.`),
                  onError: (err) => onError(err.message),
                },
              );
            }}
          >
            {save.isPending ? "Saving…" : "Save connection"}
          </button>
          <button
            className="btn tiny"
            type="button"
            disabled={busy || !info.connection}
            onClick={() => {
              onFlash("");
              onError("");
              health.mutate(info.channel, {
                onSuccess: (conn) =>
                  conn.status === "connected"
                    ? onFlash(`${info.label} connection healthy.`)
                    : onError(conn.lastError || "Health check failed."),
                onError: (err) => onError(err.message),
              });
            }}
          >
            Health check
          </button>
          <button
            className="btn tiny"
            type="button"
            disabled={busy || !info.connection}
            onClick={() => {
              onFlash("");
              onError("");
              resync.mutate(info.channel, {
                onSuccess: (result) =>
                  onFlash(
                    `${info.label} resync: ${result.published} published, ${result.failed} failed.`,
                  ),
                onError: (err) => onError(err.message),
              });
            }}
          >
            Resync drafts
          </button>
          <button
            className="btn tiny ghost"
            type="button"
            disabled={busy || !info.connection}
            onClick={() => {
              onFlash("");
              onError("");
              disconnect.mutate(info.channel, {
                onSuccess: () => onFlash(`${info.label} disconnected.`),
                onError: (err) => onError(err.message),
              });
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}

export function ChannelsView({ canManage }: { canManage: boolean }) {
  const { data: channels, isLoading } = useChannels();
  const [listingChannel, setListingChannel] = useState("");
  const [listingStatus, setListingStatus] = useState("");
  const [logChannel, setLogChannel] = useState("");
  const { data: listings } = useChannelListings(listingChannel, listingStatus);
  const { data: logs } = useChannelSyncLogs(logChannel);
  const publish = usePublishChannelListing();
  const unpublish = useUnpublishChannelListing();
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");

  const allDisabled = (channels ?? []).every((c) => !c.enabled);

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Channels</h1>
          <p className="muted small">
            External marketplace connections (Amazon, Flipkart, Myntra) and
            listing sync health.
          </p>
        </div>
      </header>

      {flash && <p className="notice success">{flash}</p>}
      {error && <p className="notice error">{error}</p>}
      {allDisabled && (
        <p className="notice error">
          All external channels are disabled. They stay behind the
          <code> external_channels </code> feature flag until partner API access
          is approved.
        </p>
      )}

      <div className="channel-grid">
        {(channels ?? []).map((info) => (
          <ChannelCard
            key={info.channel}
            info={info}
            canManage={canManage}
            onFlash={setFlash}
            onError={setError}
          />
        ))}
        {isLoading && <p className="muted pad">Loading channels…</p>}
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Listings</h2>
          <div className="chips">
            <select
              value={listingChannel}
              onChange={(e) => setListingChannel(e.target.value)}
            >
              <option value="">All channels</option>
              {(channels ?? []).map((c) => (
                <option key={c.channel} value={c.channel}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={listingStatus}
              onChange={(e) => setListingStatus(e.target.value)}
            >
              <option value="">Any status</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="error">Error</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Channel</th>
                <th>Listing</th>
                <th>Status</th>
                <th>Last synced</th>
                <th>Error</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(listings ?? []).map((row) => (
                <tr key={`${row.channel}-${row.productId}`}>
                  <td className="strong">{row.productName}</td>
                  <td>{row.channel}</td>
                  <td className="muted tiny">{row.externalListingId ?? "—"}</td>
                  <td>
                    <span
                      className={`status ${STATUS_CLASS[row.status] ?? "status-disabled"}`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="muted tiny">{fmtDate(row.lastSyncedAt)}</td>
                  <td className="muted tiny">{row.error ?? "—"}</td>
                  <td>
                    {canManage && (
                      <div className="row-actions">
                        <button
                          className="btn tiny"
                          type="button"
                          disabled={publish.isPending || unpublish.isPending}
                          onClick={() => {
                            setFlash("");
                            setError("");
                            const action =
                              row.status === "published" ? unpublish : publish;
                            action.mutate(
                              { productId: row.productId, channel: row.channel },
                              {
                                onSuccess: (result) =>
                                  setFlash(
                                    `${result.productName} → ${result.status}.`,
                                  ),
                                onError: (err) => setError(err.message),
                              },
                            );
                          }}
                        >
                          {row.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {(listings?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="muted pad">
                    No external listings yet. Publish a product to a connected
                    channel to see it here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Sync history</h2>
          <select
            value={logChannel}
            onChange={(e) => setLogChannel(e.target.value)}
          >
            <option value="">All channels</option>
            {(channels ?? []).map((c) => (
              <option key={c.channel} value={c.channel}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Channel</th>
                <th>Action</th>
                <th>Result</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {(logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="muted tiny">{fmtDate(log.createdAt)}</td>
                  <td>{log.channel}</td>
                  <td>{log.action}</td>
                  <td>
                    <span
                      className={`status ${STATUS_CLASS[log.status] ?? "status-disabled"}`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="muted tiny">{log.message || "—"}</td>
                </tr>
              ))}
              {(logs?.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={5} className="muted pad">
                    No channel activity recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

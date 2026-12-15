import { useEffect, useState } from "react";
import {
  useDeleteMarketingConnection,
  useMarketingConnections,
  useSaveMarketingConnection,
  useTestMarketingConnection,
} from "@shopkid/api";
import type { MarketingConnection } from "@shopkid/schemas";

type FieldDef = {
  key: string;
  label: string;
  secret?: boolean;
  placeholder?: string;
};

type ChannelDef = {
  channel: "whatsapp" | "sms";
  title: string;
  provider: string;
  help: string;
  fields: FieldDef[];
  phoneField?: { key: string; label: string; placeholder?: string };
};

const CHANNELS: ChannelDef[] = [
  {
    channel: "whatsapp",
    title: "WhatsApp · Meta Cloud API",
    provider: "meta",
    help:
      "Connect a Meta app: developers.facebook.com → your app → WhatsApp → API Setup. Copy the Phone number ID and generate a permanent access token.",
    fields: [
      { key: "phone_number_id", label: "Phone number ID", placeholder: "e.g. 123456789012345" },
      { key: "access_token", label: "Access token", secret: true, placeholder: "EAAB…" },
      { key: "business_account_id", label: "WhatsApp Business Account ID (optional)" },
      { key: "api_version", label: "Graph API version (optional)", placeholder: "v20.0" },
    ],
    phoneField: { key: "phone_number", label: "Display phone number (optional)", placeholder: "+91…" },
  },
  {
    channel: "sms",
    title: "SMS · Twilio",
    provider: "twilio",
    help:
      "Twilio Console → Account Info gives your Account SID and Auth token. Pick an SMS-capable sender number under Phone Numbers.",
    fields: [
      { key: "account_sid", label: "Account SID", placeholder: "AC…" },
      { key: "auth_token", label: "Auth token", secret: true },
      { key: "from_number", label: "From number (E.164)", placeholder: "+1555…" },
    ],
  },
];

type ChannelDraft = {
  config: Record<string, string>;
  phoneNumber: string;
  testTo: string;
};

function draftFor(
  connection: MarketingConnection | undefined,
  def?: ChannelDef,
): ChannelDraft {
  const secretKeys = new Set(
    (def?.fields ?? []).filter((field) => field.secret).map((field) => field.key),
  );
  const config: Record<string, string> = {};
  for (const [key, value] of Object.entries(connection?.config ?? {})) {
    if (!secretKeys.has(key) && typeof value === "string") config[key] = value;
  }
  return {
    config,
    phoneNumber: connection?.phoneNumber ?? "",
    testTo: "",
  };
}

export function ConnectionsPanel({ shopId }: { shopId: string }) {
  const { data: connections } = useMarketingConnections(shopId);
  const saveConnection = useSaveMarketingConnection();
  const deleteConnection = useDeleteMarketingConnection();
  const testConnection = useTestMarketingConnection();

  const [drafts, setDrafts] = useState<Record<string, ChannelDraft>>({});
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );
  const [testResult, setTestResult] = useState<Record<string, string>>({});

  useEffect(() => {
    const next: Record<string, ChannelDraft> = {};
    for (const def of CHANNELS) {
      const existing = drafts[def.channel];
      const connection = connections?.find((c) => c.channel === def.channel);
      const base = draftFor(connection, def);
      next[def.channel] = existing
        ? { ...base, config: { ...base.config, ...existing.config }, testTo: existing.testTo }
        : base;
    }
    setDrafts(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connections]);

  const patchDraft = (channel: string, patch: Partial<ChannelDraft>) =>
    setDrafts((current) => ({
      ...current,
      [channel]: {
        ...(current[channel] ?? { config: {}, phoneNumber: "", testTo: "" }),
        ...patch,
      },
    }));

  const patchConfig = (channel: string, key: string, value: string) =>
    setDrafts((current) => {
      const base = current[channel] ?? { config: {}, phoneNumber: "", testTo: "" };
      return {
        ...current,
        [channel]: { ...base, config: { ...base.config, [key]: value } },
      };
    });

  const save = (def: ChannelDef) => {
    const draft = drafts[def.channel] ?? draftFor(undefined, def);
    const config: Record<string, string> = {};
    for (const field of def.fields) {
      const value = (draft.config[field.key] ?? "").trim();
      if (field.secret) {
        // Only send secrets when the user typed a new value.
        if (value && !value.startsWith("•")) config[field.key] = value;
      } else if (value) {
        config[field.key] = value;
      }
    }
    const phoneNumber =
      def.channel === "sms"
        ? (draft.config.from_number ?? draft.phoneNumber).trim()
        : (draft.phoneNumber ?? "").trim();
    setNotice(null);
    saveConnection.mutate(
      {
        shopId,
        channel: def.channel,
        input: { provider: def.provider, config, phoneNumber, status: "connected" },
      },
      {
        onSuccess: () => {
          setNotice({ kind: "success", text: `${def.title} connected` });
          // Clear secret inputs after a successful save.
          setDrafts((current) => {
            const existing = current[def.channel];
            if (!existing) return current;
            const nextConfig = { ...existing.config };
            for (const field of def.fields) if (field.secret) delete nextConfig[field.key];
            return { ...current, [def.channel]: { ...existing, config: nextConfig } };
          });
        },
        onError: (error) => setNotice({ kind: "error", text: error.message }),
      },
    );
  };

  const disconnect = (def: ChannelDef) => {
    if (!window.confirm(`Disconnect ${def.title}?`)) return;
    deleteConnection.mutate(
      { shopId, channel: def.channel },
      {
        onSuccess: () =>
          setNotice({ kind: "success", text: `${def.title} disconnected` }),
        onError: (error) => setNotice({ kind: "error", text: error.message }),
      },
    );
  };

  const sendTest = (def: ChannelDef) => {
    const draft = drafts[def.channel];
    const to = (draft?.testTo ?? "").trim();
    if (!to) {
      setTestResult((current) => ({
        ...current,
        [def.channel]: "Enter a phone number to test",
      }));
      return;
    }
    testConnection.mutate(
      { shopId, channel: def.channel, to, message: "ShopKid test message" },
      {
        onSuccess: (result) =>
          setTestResult((current) => ({
            ...current,
            [def.channel]: result.ok
              ? `Test sent ✓ (${result.providerMessageId ?? "ok"})`
              : `Test failed: ${result.error ?? "unknown error"}`,
          })),
        onError: (error) =>
          setTestResult((current) => ({
            ...current,
            [def.channel]: `Test failed: ${error.message}`,
          })),
      },
    );
  };

  return (
    <div className="marketing-connections">
      {notice && <p className={`notice ${notice.kind}`}>{notice.text}</p>}
      <div className="marketing-connection-grid">
        {CHANNELS.map((def) => {
          const connection = connections?.find((c) => c.channel === def.channel);
          const draft = drafts[def.channel] ?? draftFor(undefined, def);
          const connected = Boolean(connection?.connected);
          return (
            <div className="marketing-card" key={def.channel}>
              <div className="marketing-card-head">
                <div>
                  <h3>{def.title}</h3>
                  <p className="muted tiny">{def.help}</p>
                </div>
                <span className={`badge ${connected ? "mint" : "draft"}`}>
                  {connected ? "Connected" : "Not connected"}
                </span>
              </div>

              <div className="modal-grid">
                {def.fields.map((field) => {
                  const hasStoredSecret = Boolean(connection?.config?.[field.key]);
                  return (
                    <label key={field.key}>
                      <span>{field.label}</span>
                      <input
                        type={field.secret ? "password" : "text"}
                        placeholder={
                          field.secret && hasStoredSecret
                            ? "Saved — leave blank to keep"
                            : (field.placeholder ?? "")
                        }
                        value={
                          field.secret
                            ? (draft.config[field.key] ?? "")
                            : (draft.config[field.key] ??
                              (typeof connection?.config?.[field.key] === "string"
                                ? String(connection?.config?.[field.key])
                                : ""))
                        }
                        onChange={(e) =>
                          patchConfig(def.channel, field.key, e.target.value)
                        }
                        autoComplete="off"
                      />
                    </label>
                  );
                })}
                {def.phoneField && (
                  <label>
                    <span>{def.phoneField.label}</span>
                    <input
                      placeholder={def.phoneField.placeholder ?? ""}
                      value={draft.phoneNumber}
                      onChange={(e) =>
                        patchDraft(def.channel, { phoneNumber: e.target.value })
                      }
                    />
                  </label>
                )}
              </div>

              {connection?.lastError && (
                <p className="notice error tiny">{connection.lastError}</p>
              )}

              <div className="row-actions">
                <button
                  className="btn primary tiny"
                  type="button"
                  disabled={saveConnection.isPending}
                  onClick={() => save(def)}
                >
                  {saveConnection.isPending ? "Saving…" : connected ? "Update" : "Connect"}
                </button>
                {connected && (
                  <button
                    className="btn tiny"
                    type="button"
                    onClick={() => disconnect(def)}
                    disabled={deleteConnection.isPending}
                  >
                    Disconnect
                  </button>
                )}
              </div>

              {connected && (
                <div className="inline-fields marketing-test-row">
                  <input
                    placeholder="Test phone number"
                    value={draft.testTo}
                    onChange={(e) =>
                      patchDraft(def.channel, { testTo: e.target.value })
                    }
                  />
                  <button
                    className="btn tiny"
                    type="button"
                    disabled={testConnection.isPending}
                    onClick={() => sendTest(def)}
                  >
                    {testConnection.isPending ? "Sending…" : "Send test"}
                  </button>
                  {testResult[def.channel] && (
                    <span className="muted tiny">{testResult[def.channel]}</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

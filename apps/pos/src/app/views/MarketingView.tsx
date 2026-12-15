import { useMemo, useState } from "react";
import {
  previewSegment,
  useCampaignRecipients,
  useCampaigns,
  useCreateCampaign,
  useCreateSegment,
  useCustomerTags,
  useDeleteCampaign,
  useDeleteSegment,
  useDispatchCampaign,
  useLeadSources,
  useSegments,
  useUpdateCampaign,
  useUpdateSegment,
} from "@shopkid/api";
import type {
  AudienceType,
  Campaign,
  CampaignChannel,
  CampaignStatus,
  Segment,
  SegmentFilters,
  SegmentPreview,
} from "@shopkid/schemas";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { ConnectionsPanel } from "./marketing/ConnectionsPanel";
import { GoogleMarketingTab } from "./marketing/GoogleMarketingTab";
import { RebuyRadarTab } from "./marketing/RebuyRadarTab";

const STAGES = ["new", "contacted", "qualified", "converted", "lost"];
const SOURCE_FALLBACKS = ["walk-in", "instagram", "whatsapp", "referral", "website", "ad-campaign"];
const CHANNELS: CampaignChannel[] = ["whatsapp", "sms", "email", "in-store"];
const CAMPAIGN_STATUSES: CampaignStatus[] = [
  "draft",
  "scheduled",
  "running",
  "completed",
  "cancelled",
];

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function numOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

type SegmentDraft = {
  name: string;
  description: string;
  audience: AudienceType;
  tags: string[];
  tagMatch: "any" | "all";
  city: string;
  createdWithinDays: string;
  minTotalSpend: string;
  maxTotalSpend: string;
  minOrders: string;
  maxOrders: string;
  minVisits: string;
  dormantDays: string;
  stages: string[];
  sources: string[];
};

const EMPTY_SEGMENT: SegmentDraft = {
  name: "",
  description: "",
  audience: "customers",
  tags: [],
  tagMatch: "any",
  city: "",
  createdWithinDays: "",
  minTotalSpend: "",
  maxTotalSpend: "",
  minOrders: "",
  maxOrders: "",
  minVisits: "",
  dormantDays: "",
  stages: [],
  sources: [],
};

function str(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function draftToFilters(d: SegmentDraft): SegmentFilters {
  return {
    tags: d.tags,
    tagMatch: d.tagMatch,
    city: d.city.trim() || null,
    createdWithinDays: numOrNull(d.createdWithinDays),
    minTotalSpend: numOrNull(d.minTotalSpend),
    maxTotalSpend: numOrNull(d.maxTotalSpend),
    minOrders: numOrNull(d.minOrders),
    maxOrders: numOrNull(d.maxOrders),
    minVisits: numOrNull(d.minVisits),
    dormantDays: numOrNull(d.dormantDays),
    stages: d.stages,
    sources: d.sources,
  };
}

function draftFromSegment(segment: Segment): SegmentDraft {
  const f = segment.filters;
  return {
    name: segment.name,
    description: segment.description,
    audience: segment.audience,
    tags: f.tags,
    tagMatch: f.tagMatch,
    city: f.city ?? "",
    createdWithinDays: str(f.createdWithinDays),
    minTotalSpend: str(f.minTotalSpend),
    maxTotalSpend: str(f.maxTotalSpend),
    minOrders: str(f.minOrders),
    maxOrders: str(f.maxOrders),
    minVisits: str(f.minVisits),
    dormantDays: str(f.dormantDays),
    stages: f.stages,
    sources: f.sources,
  };
}

function summarizeFilters(f: SegmentFilters): string {
  const parts: string[] = [];
  if (f.tags.length) parts.push(`tags: ${f.tags.join(", ")} (${f.tagMatch})`);
  if (f.city) parts.push(`city: ${f.city}`);
  if (f.minOrders !== null && f.minOrders !== undefined) parts.push(`orders ≥ ${f.minOrders}`);
  if (f.maxOrders !== null && f.maxOrders !== undefined) parts.push(`orders ≤ ${f.maxOrders}`);
  if (f.minTotalSpend !== null && f.minTotalSpend !== undefined)
    parts.push(`spend ≥ ₹${f.minTotalSpend}`);
  if (f.minVisits !== null && f.minVisits !== undefined) parts.push(`visits ≥ ${f.minVisits}`);
  if (f.dormantDays !== null && f.dormantDays !== undefined)
    parts.push(`dormant ${f.dormantDays}d`);
  if (f.createdWithinDays !== null && f.createdWithinDays !== undefined)
    parts.push(`new ${f.createdWithinDays}d`);
  if (f.stages.length) parts.push(`stages: ${f.stages.join(", ")}`);
  if (f.sources.length) parts.push(`sources: ${f.sources.join(", ")}`);
  return parts.join(" · ") || "Everyone";
}

function ChipInput({
  label,
  values,
  onChange,
  suggestions = [],
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const add = () => {
    const value = text.trim();
    if (!value) return;
    if (values.some((v) => v.toLowerCase() === value.toLowerCase())) {
      setText("");
      return;
    }
    onChange([...values, value]);
    setText("");
  };
  const remaining = suggestions.filter(
    (s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()),
  );
  return (
    <div className="product-tags-editor">
      <span className="muted tiny">{label}</span>
      <div className="tag-chips">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            className="tag-chip"
            onClick={() => onChange(values.filter((v) => v !== value))}
          >
            {value} ×
          </button>
        ))}
        {!values.length && <span className="muted tiny">None</span>}
      </div>
      <div className="inline-fields">
        <input
          placeholder={placeholder ?? `Add ${label.toLowerCase()}…`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button className="btn tiny" type="button" onClick={add}>
          Add
        </button>
      </div>
      {remaining.length > 0 && (
        <div className="tag-suggestions">
          {remaining.map((value) => (
            <button
              key={value}
              type="button"
              className="tag-chip suggestion"
              onClick={() => onChange([...values, value])}
            >
              + {value}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type CampaignDraft = {
  name: string;
  channel: CampaignChannel;
  segmentId: string;
  audience: AudienceType;
  message: string;
  offerCode: string;
  scheduledAt: string;
  notes: string;
  status: CampaignStatus;
};

const EMPTY_CAMPAIGN: CampaignDraft = {
  name: "",
  channel: "whatsapp",
  segmentId: "",
  audience: "customers",
  message: "",
  offerCode: "",
  scheduledAt: "",
  notes: "",
  status: "draft",
};

type MarketingTab = "sms" | "google" | "rebuy" | "segments";

export function MarketingView({ shopId }: { shopId: string }) {
  const [tab, setTab] = useState<MarketingTab>("sms");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  /* ------------------------------ Segments ------------------------------ */
  const { data: segments, isLoading: segmentsLoading } = useSegments(shopId);
  const { data: tagStats } = useCustomerTags(shopId);
  const { data: leadSources } = useLeadSources(shopId);
  const createSegment = useCreateSegment();
  const updateSegment = useUpdateSegment();
  const deleteSegment = useDeleteSegment();

  const [segmentModal, setSegmentModal] = useState(false);
  const [editingSegment, setEditingSegment] = useState<Segment | null>(null);
  const [segmentDraft, setSegmentDraft] = useState<SegmentDraft | null>(null);
  const [segmentError, setSegmentError] = useState("");
  const [segmentPreview, setSegmentPreview] = useState<SegmentPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const openSegmentCreate = () => {
    setEditingSegment(null);
    setSegmentDraft({ ...EMPTY_SEGMENT, tags: [], stages: [], sources: [] });
    setSegmentError("");
    setSegmentPreview(null);
    setSegmentModal(true);
  };
  const openSegmentEdit = (segment: Segment) => {
    setEditingSegment(segment);
    setSegmentDraft(draftFromSegment(segment));
    setSegmentError("");
    setSegmentPreview(null);
    setSegmentModal(true);
  };
  const closeSegmentModal = () => {
    setSegmentModal(false);
    setEditingSegment(null);
    setSegmentDraft(null);
    setSegmentPreview(null);
    setSegmentError("");
  };
  const patchSegment = (patch: Partial<SegmentDraft>) =>
    setSegmentDraft((current) => (current ? { ...current, ...patch } : current));

  const runSegmentPreview = () => {
    if (!segmentDraft) return;
    setPreviewing(true);
    setSegmentError("");
    previewSegment(shopId, {
      audience: segmentDraft.audience,
      filters: draftToFilters(segmentDraft),
      limit: 5,
    })
      .then((result) => setSegmentPreview(result))
      .catch((error: Error) => setSegmentError(error.message))
      .finally(() => setPreviewing(false));
  };

  const saveSegment = () => {
    if (!segmentDraft) return;
    if (!segmentDraft.name.trim()) {
      setSegmentError("Segment name is required");
      return;
    }
    const payload = {
      name: segmentDraft.name.trim(),
      description: segmentDraft.description.trim(),
      audience: segmentDraft.audience,
      filters: draftToFilters(segmentDraft),
    };
    const onSuccess = () => {
      closeSegmentModal();
      setMessage({
        kind: "success",
        text: editingSegment ? "Segment updated" : "Segment created",
      });
    };
    const onError = (error: Error) => setSegmentError(error.message);
    if (editingSegment) {
      updateSegment.mutate(
        { shopId, segmentId: editingSegment.id, ...payload },
        { onSuccess, onError },
      );
    } else {
      createSegment.mutate({ shopId, ...payload }, { onSuccess, onError });
    }
  };

  const removeSegment = (segment: Segment) => {
    if (!window.confirm(`Delete segment "${segment.name}"?`)) return;
    deleteSegment.mutate(
      { shopId, segmentId: segment.id },
      {
        onSuccess: () => setMessage({ kind: "success", text: "Segment deleted" }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const segmentColumns = useMemo<ColumnDef<Segment>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Segment",
        cell: (info) => (
          <div>
            <p className="strong">{info.getValue<string>()}</p>
            {info.row.original.description && (
              <p className="muted tiny">{info.row.original.description}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "audience",
        header: "Audience",
        cell: (info) => <span className="badge">{info.getValue<string>()}</span>,
      },
      {
        id: "filters",
        header: "Rules",
        enableSorting: false,
        cell: (info) => (
          <span className="muted small">{summarizeFilters(info.row.original.filters)}</span>
        ),
      },
      {
        accessorKey: "memberCount",
        header: "Members",
        cell: (info) => <span className="strong">{info.getValue<number>()}</span>,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        enableHiding: false,
        cell: (info) => (
          <div className="row-actions compact">
            <button
              className="btn tiny"
              type="button"
              onClick={() => openSegmentEdit(info.row.original)}
            >
              Edit
            </button>
            <button
              className="btn tiny"
              type="button"
              onClick={() => removeSegment(info.row.original)}
            >
              Delete
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  /* ------------------------------ Campaigns ------------------------------ */
  const { data: campaigns, isLoading: campaignsLoading } = useCampaigns(shopId);
  const createCampaign = useCreateCampaign();
  const updateCampaign = useUpdateCampaign();
  const removeCampaignMutation = useDeleteCampaign();
  const dispatchCampaign = useDispatchCampaign();

  const [campaignModal, setCampaignModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [campaignDraft, setCampaignDraft] = useState<CampaignDraft | null>(null);
  const [campaignError, setCampaignError] = useState("");
  const [viewingCampaign, setViewingCampaign] = useState<Campaign | null>(null);
  const recipients = useCampaignRecipients(viewingCampaign?.id ?? "");

  const openCampaignCreate = () => {
    setEditingCampaign(null);
    setCampaignDraft({ ...EMPTY_CAMPAIGN });
    setCampaignError("");
    setCampaignModal(true);
  };
  const openCampaignEdit = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setCampaignDraft({
      name: campaign.name,
      channel: campaign.channel,
      segmentId: campaign.segmentId ?? "",
      audience: campaign.audience,
      message: campaign.message,
      offerCode: campaign.offerCode,
      scheduledAt: campaign.scheduledAt ? campaign.scheduledAt.slice(0, 16) : "",
      notes: campaign.notes,
      status: campaign.status,
    });
    setCampaignError("");
    setCampaignModal(true);
  };
  const closeCampaignModal = () => {
    setCampaignModal(false);
    setEditingCampaign(null);
    setCampaignDraft(null);
    setCampaignError("");
  };
  const patchCampaign = (patch: Partial<CampaignDraft>) =>
    setCampaignDraft((current) => (current ? { ...current, ...patch } : current));

  const saveCampaign = () => {
    if (!campaignDraft) return;
    if (!campaignDraft.name.trim()) {
      setCampaignError("Campaign name is required");
      return;
    }
    const scheduledAt = campaignDraft.scheduledAt
      ? new Date(campaignDraft.scheduledAt).toISOString()
      : null;
    const payload = {
      name: campaignDraft.name.trim(),
      channel: campaignDraft.channel,
      segmentId: campaignDraft.segmentId || null,
      audience: campaignDraft.audience,
      message: campaignDraft.message.trim(),
      offerCode: campaignDraft.offerCode.trim(),
      scheduledAt,
      notes: campaignDraft.notes.trim(),
    };
    const onSuccess = () => {
      closeCampaignModal();
      setMessage({
        kind: "success",
        text: editingCampaign ? "Campaign updated" : "Campaign created",
      });
    };
    const onError = (error: Error) => setCampaignError(error.message);
    if (editingCampaign) {
      updateCampaign.mutate(
        {
          shopId,
          campaignId: editingCampaign.id,
          ...payload,
          status: campaignDraft.status,
        },
        { onSuccess, onError },
      );
    } else {
      createCampaign.mutate({ shopId, ...payload }, { onSuccess, onError });
    }
  };

  const dispatch = (campaign: Campaign) => {
    setMessage(null);
    dispatchCampaign.mutate(
      { shopId, campaignId: campaign.id },
      {
        onSuccess: (result) =>
          setMessage({
            kind: "success",
            text: `${campaign.name}: sent ${result.sent}, failed ${result.failed} of ${result.recipientsTotal}`,
          }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const removeCampaign = (campaign: Campaign) => {
    if (!window.confirm(`Delete campaign "${campaign.name}"?`)) return;
    removeCampaignMutation.mutate(
      { shopId, campaignId: campaign.id },
      {
        onSuccess: () => setMessage({ kind: "success", text: "Campaign deleted" }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const campaignColumns = useMemo<ColumnDef<Campaign>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Campaign",
        cell: (info) => (
          <div>
            <p className="strong">{info.getValue<string>()}</p>
            <p className="muted tiny">
              {info.row.original.segmentName
                ? `Segment: ${info.row.original.segmentName}`
                : `Audience: ${info.row.original.audience}`}
            </p>
          </div>
        ),
      },
      { accessorKey: "channel", header: "Channel" },
      {
        accessorKey: "audienceCount",
        header: "Audience",
        cell: (info) => <span className="strong">{info.getValue<number>()}</span>,
      },
      {
        id: "status",
        header: "Status",
        cell: (info) => {
          const status = info.row.original.status;
          const cls =
            status === "completed"
              ? "badge mint"
              : status === "cancelled"
                ? "badge danger"
                : status === "draft"
                  ? "badge draft"
                  : "badge";
          return <span className={cls}>{status}</span>;
        },
      },
      {
        id: "delivery",
        header: "Sent",
        enableSorting: false,
        cell: (info) => (
          <span className="muted small">
            {info.row.original.sentCount}/{info.row.original.audienceCount}
          </span>
        ),
      },
      {
        accessorKey: "scheduledAt",
        header: "Scheduled",
        cell: (info) => fmtDate(info.getValue<string | null>()),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        enableHiding: false,
        cell: (info) => {
          const campaign = info.row.original;
          return (
            <div className="row-actions compact">
              <button
                className="btn tiny"
                type="button"
                onClick={() => openCampaignEdit(campaign)}
              >
                Edit
              </button>
              <button
                className="btn tiny"
                type="button"
                onClick={() => setViewingCampaign(campaign)}
              >
                Recipients
              </button>
              <button
                className="btn tiny primary"
                type="button"
                disabled={
                  dispatchCampaign.isPending || campaign.status === "completed"
                }
                onClick={() => dispatch(campaign)}
              >
                {campaign.status === "completed" ? "Sent" : "Dispatch"}
              </button>
              <button
                className="btn tiny"
                type="button"
                onClick={() => removeCampaign(campaign)}
              >
                Delete
              </button>
            </div>
          );
        },
      },
    ],
    [dispatchCampaign.isPending],
  );

  const sourceSuggestions = Array.from(
    new Set([...SOURCE_FALLBACKS, ...(leadSources ?? []).map((s) => s.source)]),
  );
  const tagSuggestions = (tagStats ?? []).map((s) => s.tag);
  const segmentOptions = segments ?? [];

  return (
    <div className="leads-view">
      <div className="panel">
        <div className="panel-head">
          <h2>Marketing</h2>
          <div className="marketing-tabs">
            <button
              className={`btn tiny ${tab === "sms" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("sms")}
            >
              SMS &amp; WhatsApp
            </button>
            <button
              className={`btn tiny ${tab === "google" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("google")}
            >
              Google Marketing
            </button>
            <button
              className={`btn tiny ${tab === "rebuy" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("rebuy")}
            >
              Rebuy Radar
            </button>
            <button
              className={`btn tiny ${tab === "segments" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("segments")}
            >
              Segments ({segmentOptions.length})
            </button>
          </div>
        </div>
        {message && <p className={`notice ${message.kind}`}>{message.text}</p>}

        {tab === "segments" && (
          <DataTable
            columns={segmentColumns}
            data={segmentOptions}
            isLoading={segmentsLoading}
            loadingText="Loading segments…"
            emptyText="No segments yet. Create one to group customers or leads."
            config={{
              showSerialNumber: true,
              enableFiltering: false,
              enableSorting: true,
              enableColumnVisibility: true,
            }}
            renderToolbar={() => (
              <button className="btn tiny primary" type="button" onClick={openSegmentCreate}>
                + New segment
              </button>
            )}
          />
        )}

        {tab === "sms" && (
          <>
            <ConnectionsPanel shopId={shopId} />
            <div className="marketing-section-title">
              <h3>Promotional campaigns · WhatsApp &amp; SMS</h3>
              <button className="btn tiny primary" type="button" onClick={openCampaignCreate}>
                + New campaign
              </button>
            </div>
            <DataTable
              columns={campaignColumns}
              data={campaigns ?? []}
              isLoading={campaignsLoading}
              loadingText="Loading campaigns…"
              emptyText="No campaigns yet. Connect a channel above and create your first campaign."
              config={{
                showSerialNumber: true,
                enableFiltering: false,
                enableSorting: true,
                enableColumnVisibility: true,
              }}
            />
          </>
        )}

        {tab === "google" && <GoogleMarketingTab shopId={shopId} />}
        {tab === "rebuy" && <RebuyRadarTab shopId={shopId} />}
      </div>

      {/* Segment modal */}
      {segmentModal && segmentDraft && (
        <div className="modal-backdrop" onClick={closeSegmentModal}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>{editingSegment ? `Edit segment · ${editingSegment.name}` : "New segment"}</h2>
              <button className="link" type="button" onClick={closeSegmentModal}>
                ✕
              </button>
            </div>

            <div className="modal-grid">
              <label>
                <span>Name</span>
                <input
                  value={segmentDraft.name}
                  onChange={(e) => patchSegment({ name: e.target.value })}
                />
              </label>
              <label>
                <span>Audience</span>
                <select
                  value={segmentDraft.audience}
                  onChange={(e) =>
                    patchSegment({ audience: e.target.value as AudienceType })
                  }
                >
                  <option value="customers">Customers</option>
                  <option value="leads">Leads</option>
                </select>
              </label>
              <label className="full">
                <span>Description</span>
                <input
                  value={segmentDraft.description}
                  onChange={(e) => patchSegment({ description: e.target.value })}
                />
              </label>
            </div>

            <ChipInput
              label="Tags"
              values={segmentDraft.tags}
              onChange={(tags) => patchSegment({ tags })}
              suggestions={tagSuggestions}
              placeholder="Add tag (e.g. women, top, varthur, SDA)…"
            />
            <div className="modal-grid">
              <label>
                <span>Tag matching</span>
                <select
                  value={segmentDraft.tagMatch}
                  onChange={(e) =>
                    patchSegment({ tagMatch: e.target.value as "any" | "all" })
                  }
                >
                  <option value="any">Match any tag</option>
                  <option value="all">Match all tags</option>
                </select>
              </label>
              <label>
                <span>City</span>
                <input
                  value={segmentDraft.city}
                  onChange={(e) => patchSegment({ city: e.target.value })}
                />
              </label>

              {segmentDraft.audience === "customers" ? (
                <>
                  <label>
                    <span>Min orders</span>
                    <input
                      type="number"
                      min={0}
                      value={segmentDraft.minOrders}
                      onChange={(e) => patchSegment({ minOrders: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Max orders</span>
                    <input
                      type="number"
                      min={0}
                      value={segmentDraft.maxOrders}
                      onChange={(e) => patchSegment({ maxOrders: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Min total spend ₹</span>
                    <input
                      type="number"
                      min={0}
                      value={segmentDraft.minTotalSpend}
                      onChange={(e) => patchSegment({ minTotalSpend: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Max total spend ₹</span>
                    <input
                      type="number"
                      min={0}
                      value={segmentDraft.maxTotalSpend}
                      onChange={(e) => patchSegment({ maxTotalSpend: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Min visits</span>
                    <input
                      type="number"
                      min={0}
                      value={segmentDraft.minVisits}
                      onChange={(e) => patchSegment({ minVisits: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>Dormant for (days)</span>
                    <input
                      type="number"
                      min={1}
                      value={segmentDraft.dormantDays}
                      onChange={(e) => patchSegment({ dormantDays: e.target.value })}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    <span>Stages</span>
                    <select
                      multiple
                      value={segmentDraft.stages}
                      onChange={(e) =>
                        patchSegment({
                          stages: Array.from(e.target.selectedOptions).map(
                            (o) => o.value,
                          ),
                        })
                      }
                    >
                      {STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {stage}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <label>
                <span>Created within (days)</span>
                <input
                  type="number"
                  min={1}
                  value={segmentDraft.createdWithinDays}
                  onChange={(e) => patchSegment({ createdWithinDays: e.target.value })}
                />
              </label>
            </div>

            {segmentDraft.audience === "leads" && (
              <ChipInput
                label="Sources"
                values={segmentDraft.sources}
                onChange={(sources) => patchSegment({ sources })}
                suggestions={sourceSuggestions}
              />
            )}

            {segmentPreview && (
              <div className="notice success">
                <p className="strong">{segmentPreview.total} matching {segmentDraft.audience}</p>
                {segmentPreview.items.length > 0 && (
                  <p className="small">
                    {segmentPreview.items.map((m) => m.name).join(", ")}
                    {segmentPreview.total > segmentPreview.items.length ? " …" : ""}
                  </p>
                )}
              </div>
            )}
            {segmentError && <p className="notice error">{segmentError}</p>}

            <div className="row-actions">
              <button className="btn" type="button" onClick={runSegmentPreview} disabled={previewing}>
                {previewing ? "Previewing…" : "Preview audience"}
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={saveSegment}
                disabled={createSegment.isPending || updateSegment.isPending}
              >
                {createSegment.isPending || updateSegment.isPending
                  ? "Saving…"
                  : editingSegment
                    ? "Save changes"
                    : "Create segment"}
              </button>
              <button className="btn" type="button" onClick={closeSegmentModal}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Campaign modal */}
      {campaignModal && campaignDraft && (
        <div className="modal-backdrop" onClick={closeCampaignModal}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>
                {editingCampaign ? `Edit campaign · ${editingCampaign.name}` : "New campaign"}
              </h2>
              <button className="link" type="button" onClick={closeCampaignModal}>
                ✕
              </button>
            </div>

            <div className="modal-grid">
              <label>
                <span>Name</span>
                <input
                  value={campaignDraft.name}
                  onChange={(e) => patchCampaign({ name: e.target.value })}
                />
              </label>
              <label>
                <span>Channel</span>
                <select
                  value={campaignDraft.channel}
                  onChange={(e) =>
                    patchCampaign({ channel: e.target.value as CampaignChannel })
                  }
                >
                  {CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {channel}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Segment</span>
                <select
                  value={campaignDraft.segmentId}
                  onChange={(e) => patchCampaign({ segmentId: e.target.value })}
                >
                  <option value="">No segment (manual audience)</option>
                  {segmentOptions.map((segment) => (
                    <option key={segment.id} value={segment.id}>
                      {segment.name} · {segment.audience} ({segment.memberCount})
                    </option>
                  ))}
                </select>
              </label>
              {!campaignDraft.segmentId && (
                <label>
                  <span>Audience</span>
                  <select
                    value={campaignDraft.audience}
                    onChange={(e) =>
                      patchCampaign({ audience: e.target.value as AudienceType })
                    }
                  >
                    <option value="customers">All customers</option>
                    <option value="leads">All leads</option>
                  </select>
                </label>
              )}
              <label>
                <span>Offer code</span>
                <input
                  value={campaignDraft.offerCode}
                  onChange={(e) => patchCampaign({ offerCode: e.target.value })}
                />
              </label>
              <label>
                <span>Schedule</span>
                <input
                  type="datetime-local"
                  value={campaignDraft.scheduledAt}
                  onChange={(e) => patchCampaign({ scheduledAt: e.target.value })}
                />
              </label>
              {editingCampaign && (
                <label>
                  <span>Status</span>
                  <select
                    value={campaignDraft.status}
                    onChange={(e) =>
                      patchCampaign({ status: e.target.value as CampaignStatus })
                    }
                  >
                    {CAMPAIGN_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <label className="modal-note">
              <span>Message</span>
              <textarea
                rows={3}
                value={campaignDraft.message}
                onChange={(e) => patchCampaign({ message: e.target.value })}
              />
            </label>
            <label className="modal-note">
              <span>Internal notes</span>
              <textarea
                rows={2}
                value={campaignDraft.notes}
                onChange={(e) => patchCampaign({ notes: e.target.value })}
              />
            </label>

            {campaignError && <p className="notice error">{campaignError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={saveCampaign}
                disabled={createCampaign.isPending || updateCampaign.isPending}
              >
                {createCampaign.isPending || updateCampaign.isPending
                  ? "Saving…"
                  : editingCampaign
                    ? "Save changes"
                    : "Create campaign"}
              </button>
              <button className="btn" type="button" onClick={closeCampaignModal}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recipients modal */}
      {viewingCampaign && (
        <div className="modal-backdrop" onClick={() => setViewingCampaign(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>Recipients · {viewingCampaign.name}</h2>
              <button className="link" type="button" onClick={() => setViewingCampaign(null)}>
                ✕
              </button>
            </div>
            {recipients.isLoading ? (
              <p className="muted pad">Loading recipients…</p>
            ) : !(recipients.data ?? []).length ? (
              <p className="muted pad">
                No recipients yet. Dispatch the campaign to build and send the audience.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(recipients.data ?? []).map((recipient) => (
                      <tr key={recipient.id}>
                        <td className="strong">{recipient.name}</td>
                        <td>{recipient.phone || "—"}</td>
                        <td>{recipient.email || "—"}</td>
                        <td>
                          <span
                            className={`badge ${
                              recipient.status === "sent"
                                ? "mint"
                                : recipient.status === "failed"
                                  ? "danger"
                                  : "draft"
                            }`}
                          >
                            {recipient.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                disabled={dispatchCampaign.isPending || viewingCampaign.status === "completed"}
                onClick={() => dispatch(viewingCampaign)}
              >
                {viewingCampaign.status === "completed" ? "Already sent" : "Dispatch now"}
              </button>
              <button className="btn" type="button" onClick={() => setViewingCampaign(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

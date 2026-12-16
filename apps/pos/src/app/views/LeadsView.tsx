import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  useConvertLead,
  useCreateLead,
  useCustomerTags,
  useDeleteLead,
  useDeleteLeadsWithoutPhone,
  useImportLeads,
  useLeadSources,
  useLeadSummary,
  useLeads,
  useUpdateLead,
} from "@shopkid/api";
import type { Lead, LeadStage } from "@shopkid/schemas";
import { useAuthStore } from "@shopkid/state";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { LeadMarketplaceTab } from "./leads/LeadMarketplaceTab";
import { LeadWalletTab } from "./leads/LeadWalletTab";
import { PurchasedLeadsTab } from "./leads/PurchasedLeadsTab";

const STAGES: LeadStage[] = ["new", "contacted", "qualified", "converted", "lost"];
const COMMON_SOURCES = [
  "walk-in",
  "instagram",
  "whatsapp",
  "referral",
  "website",
  "ad-campaign",
  "csv-import",
];

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

type LeadDraft = {
  name: string;
  phone: string;
  email: string;
  company: string;
  city: string;
  source: string;
  stage: LeadStage;
  notes: string;
  tags: string[];
};

const EMPTY_DRAFT: LeadDraft = {
  name: "",
  phone: "",
  email: "",
  company: "",
  city: "",
  source: "walk-in",
  stage: "new",
  notes: "",
  tags: [],
};

function draftFromLead(lead: Lead): LeadDraft {
  return {
    name: lead.name,
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    company: lead.company ?? "",
    city: lead.city ?? "",
    source: lead.source,
    stage: lead.stage,
    notes: lead.notes ?? "",
    tags: lead.tags,
  };
}

export function MyLeadsTab({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 25;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [stageFilter, setStageFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  useEffect(() => {
    setPage(1);
  }, [deferredSearch, stageFilter, sourceFilter]);

  const { data: leadPage, isLoading } = useLeads(
    shopId,
    deferredSearch,
    page,
    PAGE_SIZE,
    stageFilter,
    sourceFilter,
  );
  const { data: summary } = useLeadSummary(shopId);
  const { data: sources } = useLeadSources(shopId);
  const { data: customerTagStats } = useCustomerTags(shopId);
  const createLead = useCreateLead();
  const updateLead = useUpdateLead();
  const convertLead = useConvertLead();
  const deleteLead = useDeleteLead();
  const deleteLeadsWithoutPhone = useDeleteLeadsWithoutPhone();
  const importLeads = useImportLeads();
  const canManageLeads = useAuthStore(
    (s) => s.session?.employee.permissions.includes("settings.manage") ?? false,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importDryRun, setImportDryRun] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [editing, setEditing] = useState<Lead | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<LeadDraft | null>(null);
  const [newTag, setNewTag] = useState("");
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const rows = leadPage?.items ?? [];
  const listTotal = leadPage?.total ?? 0;
  const total = summary?.total ?? 0;
  const newCount = summary?.new ?? 0;
  const contacted = summary?.contacted ?? 0;
  const qualified = summary?.qualified ?? 0;
  const convertedCount = summary?.converted ?? 0;
  const withoutPhoneCount = summary?.withoutPhone ?? 0;

  const removeLead = (lead: Lead) => {
    if (!window.confirm(`Delete lead "${lead.name}"? This cannot be undone.`)) {
      return;
    }
    setMessage(null);
    deleteLead.mutate(
      { shopId, leadId: lead.id },
      {
        onSuccess: () =>
          setMessage({ kind: "success", text: `Deleted ${lead.name}` }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const removeWithoutPhone = () => {
    if (!withoutPhoneCount) return;
    if (
      !window.confirm(
        `Delete ${withoutPhoneCount} lead(s) with no phone number? This cannot be undone.`,
      )
    ) {
      return;
    }
    setMessage(null);
    deleteLeadsWithoutPhone.mutate(
      { shopId },
      {
        onSuccess: (deleted) =>
          setMessage({
            kind: "success",
            text: `Deleted ${deleted} lead(s) without a phone number`,
          }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const openCreate = () => {
    setEditing(null);
    setDraft({ ...EMPTY_DRAFT, tags: [] });
    setNewTag("");
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (lead: Lead) => {
    setEditing(lead);
    setDraft(draftFromLead(lead));
    setNewTag("");
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setDraft(null);
    setNewTag("");
    setFormError("");
  };

  const patchDraft = (patch: Partial<LeadDraft>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  const addTag = () => {
    const tag = newTag.trim();
    if (!tag || !draft) return;
    if (draft.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setNewTag("");
      return;
    }
    patchDraft({ tags: [...draft.tags, tag] });
    setNewTag("");
  };

  const removeTag = (tag: string) =>
    patchDraft({ tags: (draft?.tags ?? []).filter((t) => t !== tag) });

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setFormError("Name is required");
      return;
    }
    const payload = {
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      company: draft.company.trim(),
      city: draft.city.trim(),
      source: draft.source.trim() || "manual",
      stage: draft.stage,
      notes: draft.notes.trim(),
      tags: draft.tags,
    };
    const onSuccess = () => {
      closeModal();
      setMessage({
        kind: "success",
        text: editing ? "Lead updated" : "Lead captured",
      });
    };
    const onError = (error: Error) => setFormError(error.message);
    if (editing) {
      updateLead.mutate(
        { shopId, leadId: editing.id, ...payload },
        { onSuccess, onError },
      );
    } else {
      createLead.mutate({ shopId, ...payload }, { onSuccess, onError });
    }
  };

  const convert = (lead: Lead) => {
    setMessage(null);
    convertLead.mutate(
      { shopId, leadId: lead.id },
      {
        onSuccess: (result) =>
          setMessage({
            kind: "success",
            text: `${result.lead.name} converted to a customer`,
          }),
        onError: (error) =>
          setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const onImportFile = (file: File | undefined) => {
    if (!file) return;
    setImportMessage(null);
    importLeads.mutate(
      { shopId, file, dryRun: importDryRun },
      {
        onSuccess: (report) => {
          setImportMessage({
            kind: "success",
            text: `${report.dry_run ? "Dry run: " : ""}${report.created} created · ${report.updated} updated · ${report.skipped} skipped (${report.rows_read} rows)${report.errors.length ? ` · ${report.errors.length} row error(s)` : ""}`,
          });
        },
        onError: (error) =>
          setImportMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const columns = useMemo<ColumnDef<Lead>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Lead",
        cell: (info) => (
          <div>
            <p className="strong">
              {info.getValue<string>()}{" "}
              {info.row.original.leadType === "platform" && (
                <span className="badge">Platform</span>
              )}
            </p>
            <p className="muted tiny">
              {[info.row.original.phone, info.row.original.email]
                .filter(Boolean)
                .join(" · ") || "No contact"}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "stage",
        header: "Stage",
        cell: (info) => {
          const stage = info.getValue<LeadStage>();
          const cls =
            stage === "converted"
              ? "badge mint"
              : stage === "lost"
                ? "badge danger"
                : stage === "new"
                  ? "badge draft"
                  : "badge";
          return <span className={cls}>{stage}</span>;
        },
      },
      { accessorKey: "source", header: "Source" },
      {
        id: "tags",
        header: "Tags",
        enableSorting: false,
        cell: (info) => (
          <div className="crm-tags">
            {info.row.original.tags.length ? (
              info.row.original.tags.map((tag) => (
                <span className="tag-chip" key={tag}>
                  {tag}
                </span>
              ))
            ) : (
              <span className="muted tiny">—</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Captured",
        cell: (info) => fmtDate(info.getValue<string>()),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        enableHiding: false,
        cell: (info) => {
          const lead = info.row.original;
          const converted = lead.stage === "converted" || Boolean(lead.customerId);
          return (
            <div className="row-actions compact">
              <button
                className="btn tiny"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  openEdit(lead);
                }}
              >
                Edit
              </button>
              {converted ? (
                <span className="badge mint">Converted</span>
              ) : (
                <button
                  className="btn tiny primary"
                  type="button"
                  disabled={convertLead.isPending}
                  onClick={(event) => {
                    event.stopPropagation();
                    convert(lead);
                  }}
                >
                  Convert
                </button>
              )}
              {canManageLeads && (
                <button
                  className="btn tiny"
                  type="button"
                  disabled={deleteLead.isPending}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeLead(lead);
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [convertLead.isPending, canManageLeads, deleteLead.isPending],
  );

  const sourceOptions = Array.from(
    new Set([...COMMON_SOURCES, ...(sources ?? []).map((s) => s.source)]),
  );
  const tagSuggestions = (customerTagStats ?? [])
    .map((stat) => stat.tag)
    .filter(
      (tag) =>
        !(draft?.tags ?? []).some((t) => t.toLowerCase() === tag.toLowerCase()),
    );

  return (
    <div className="leads-view">
      <div className="stat-row">
        <div className="stat">
          <p className="muted small">Total leads</p>
          <p className="stat-value">{total}</p>
        </div>
        <div className="stat">
          <p className="muted small">New</p>
          <p className="stat-value">{newCount}</p>
        </div>
        <div className="stat">
          <p className="muted small">Contacted</p>
          <p className="stat-value">{contacted}</p>
        </div>
        <div className="stat">
          <p className="muted small">Qualified</p>
          <p className="stat-value">{qualified}</p>
        </div>
        <div className="stat">
          <p className="muted small">Converted</p>
          <p className="stat-value">{convertedCount}</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Leads · potential customers</h2>
            <p className="muted tiny">
              CSV upload columns: Name, Phone, Email, Company, City, Source,
              Stage, Tags, Gender, Notes
            </p>
          </div>
          <div className="row-actions compact">
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={importDryRun}
                onChange={(e) => setImportDryRun(e.target.checked)}
              />
              <span>Dry run</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                onImportFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              className="btn tiny"
              type="button"
              disabled={importLeads.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              {importLeads.isPending ? "Uploading…" : "Upload CSV"}
            </button>
            <button className="btn tiny primary" type="button" onClick={openCreate}>
              + Add lead
            </button>
            {canManageLeads && (
              <button
                className="btn tiny"
                type="button"
                disabled={
                  withoutPhoneCount === 0 || deleteLeadsWithoutPhone.isPending
                }
                title="Delete leads with no phone number"
                onClick={removeWithoutPhone}
              >
                {deleteLeadsWithoutPhone.isPending
                  ? "Deleting…"
                  : `Delete without phone (${withoutPhoneCount})`}
              </button>
            )}
          </div>
        </div>
        {message && <p className={`notice ${message.kind}`}>{message.text}</p>}
        {importMessage && (
          <p className={`notice ${importMessage.kind}`}>{importMessage.text}</p>
        )}
        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          loadingText="Loading leads…"
          emptyText="No leads yet. Capture your first lead with “Add lead”."
          config={{
            showSerialNumber: true,
            enableFiltering: false,
            enableSorting: true,
            enableColumnVisibility: true,
            initialSorting: [{ id: "createdAt", desc: true }],
            serverPagination: {
              totalItems: listTotal,
              currentPage: page,
              pageSize: PAGE_SIZE,
              onPageChange: (nextPage) => setPage(nextPage),
            },
          }}
          renderFilters={() => (
            <>
              <select
                className="search compact"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
              >
                <option value="">All stages</option>
                {STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
              <select
                className="search compact"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <option value="">All sources</option>
                {(sources ?? []).map((stat) => (
                  <option key={stat.source} value={stat.source}>
                    {stat.source} ({stat.count})
                  </option>
                ))}
              </select>
              <input
                className="search compact"
                placeholder="Search name, phone, email, tag…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </>
          )}
        />
      </div>

      {modalOpen && draft && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>{editing ? `Edit lead · ${editing.name}` : "Capture lead"}</h2>
              <button className="link" type="button" onClick={closeModal}>
                ✕
              </button>
            </div>

            <div className="modal-grid">
              <label>
                <span>Name</span>
                <input
                  value={draft.name}
                  onChange={(e) => patchDraft({ name: e.target.value })}
                />
              </label>
              <label>
                <span>Phone</span>
                <input
                  value={draft.phone}
                  onChange={(e) => patchDraft({ phone: e.target.value })}
                />
              </label>
              <label>
                <span>Email</span>
                <input
                  value={draft.email}
                  onChange={(e) => patchDraft({ email: e.target.value })}
                />
              </label>
              <label>
                <span>Company</span>
                <input
                  value={draft.company}
                  onChange={(e) => patchDraft({ company: e.target.value })}
                />
              </label>
              <label>
                <span>City</span>
                <input
                  value={draft.city}
                  onChange={(e) => patchDraft({ city: e.target.value })}
                />
              </label>
              <label>
                <span>Source</span>
                <input
                  list="lead-source-options"
                  value={draft.source}
                  onChange={(e) => patchDraft({ source: e.target.value })}
                />
                <datalist id="lead-source-options">
                  {sourceOptions.map((source) => (
                    <option key={source} value={source} />
                  ))}
                </datalist>
              </label>
              <label>
                <span>Stage</span>
                <select
                  value={draft.stage}
                  onChange={(e) =>
                    patchDraft({ stage: e.target.value as LeadStage })
                  }
                >
                  {STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="product-tags-editor">
              <span className="muted tiny">Tags</span>
              <div className="tag-chips">
                {draft.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="tag-chip"
                    onClick={() => removeTag(tag)}
                  >
                    {tag} ×
                  </button>
                ))}
                {!draft.tags.length && (
                  <span className="muted tiny">No tags yet</span>
                )}
              </div>
              <div className="inline-fields">
                <input
                  placeholder="Add tag (e.g. women, top, varthur, SDA)…"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <button className="btn tiny" type="button" onClick={addTag}>
                  Add tag
                </button>
              </div>
              {tagSuggestions.length > 0 && (
                <div className="tag-suggestions">
                  {tagSuggestions.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="tag-chip suggestion"
                      onClick={() => patchDraft({ tags: [...(draft?.tags ?? []), tag] })}
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="modal-note">
              <span>Notes</span>
              <textarea
                rows={3}
                value={draft.notes}
                onChange={(e) => patchDraft({ notes: e.target.value })}
              />
            </label>

            {formError && <p className="notice error">{formError}</p>}
            <div className="row-actions">
              <button
                className="btn primary"
                type="button"
                onClick={save}
                disabled={createLead.isPending || updateLead.isPending}
              >
                {createLead.isPending || updateLead.isPending
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Capture lead"}
              </button>
              <button className="btn" type="button" onClick={closeModal}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type LeadsTab = "mine" | "marketplace" | "purchased" | "wallet";

export function LeadsView({ shopId }: { shopId: string }) {
  const [tab, setTab] = useState<LeadsTab>("mine");

  return (
    <div className="leads-view">
      <div className="panel">
        <div className="panel-head">
          <h2>Leads</h2>
          <div className="marketing-tabs">
            <button
              className={`btn tiny ${tab === "mine" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("mine")}
            >
              My Leads
            </button>
            <button
              className={`btn tiny ${tab === "marketplace" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("marketplace")}
            >
              Lead Marketplace
            </button>
            <button
              className={`btn tiny ${tab === "purchased" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("purchased")}
            >
              Purchased Leads
            </button>
            <button
              className={`btn tiny ${tab === "wallet" ? "primary" : ""}`}
              type="button"
              onClick={() => setTab("wallet")}
            >
              Credits &amp; Wallet
            </button>
          </div>
        </div>
      </div>

      {tab === "mine" && <MyLeadsTab shopId={shopId} />}
      {tab === "marketplace" && <LeadMarketplaceTab shopId={shopId} />}
      {tab === "purchased" && <PurchasedLeadsTab shopId={shopId} />}
      {tab === "wallet" && <LeadWalletTab shopId={shopId} />}
    </div>
  );
}

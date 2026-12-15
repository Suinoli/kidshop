import { useMemo, useRef, useState } from "react";
import {
  useImportPlatformLeads,
  useLeadWallet,
  usePlatformLeadFacets,
  usePlatformLeads,
  usePurchasePlatformLeads,
  type PlatformLeadFilters,
} from "@shopkid/api";
import type { PlatformLeadCard } from "@shopkid/schemas";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";

const FACET_GROUPS = ["languages", "interests", "purchase_categories"] as const;

function labelize(value: string) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function fmtMoney(value: number) {
  if (!value) return "—";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function LeadMarketplaceTab({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 20;
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [gender, setGender] = useState("");
  const [incomeGroup, setIncomeGroup] = useState("");
  const [ageBand, setAgeBand] = useState("");
  const [city, setCity] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [primaryLanguage, setPrimaryLanguage] = useState("");
  const [minLeadScore, setMinLeadScore] = useState("");
  const [hasKids, setHasKids] = useState("");
  const [facetSelections, setFacetSelections] = useState<Record<string, string[]>>({});
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [maxLeads, setMaxLeads] = useState("10");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importDryRun, setImportDryRun] = useState(true);
  const [importResult, setImportResult] = useState<string>("");

  const { data: facets } = usePlatformLeadFacets(shopId);
  const { data: wallet } = useLeadWallet(shopId);
  const purchase = usePurchasePlatformLeads();
  const importLeads = useImportPlatformLeads();

  const filters = useMemo<PlatformLeadFilters>(() => {
    const cleanFacets: Record<string, string[]> = {};
    for (const [key, values] of Object.entries(facetSelections)) {
      if (values.length) cleanFacets[key] = values;
    }
    return {
      q: q.trim() || undefined,
      gender: gender || undefined,
      incomeGroup: incomeGroup || undefined,
      ageBand: ageBand || undefined,
      city: city.trim() || undefined,
      educationLevel: educationLevel || undefined,
      primaryLanguage: primaryLanguage || undefined,
      minLeadScore: minLeadScore ? Number(minLeadScore) : undefined,
      hasKids: hasKids === "" ? undefined : hasKids === "true",
      facets: Object.keys(cleanFacets).length ? cleanFacets : undefined,
    };
  }, [
    q,
    gender,
    incomeGroup,
    ageBand,
    city,
    educationLevel,
    primaryLanguage,
    minLeadScore,
    hasKids,
    facetSelections,
  ]);

  const offset = (page - 1) * PAGE_SIZE;
  const { data: leadPage, isLoading } = usePlatformLeads(
    shopId,
    filters,
    PAGE_SIZE,
    offset,
  );
  const rows = leadPage?.items ?? [];
  const total = leadPage?.total ?? 0;
  const creditsPerLead = leadPage?.creditsPerLead ?? 10;

  const selectableOnPage = rows.filter((row) => !row.purchased).map((row) => row.id);
  const allSelected =
    selectableOnPage.length > 0 &&
    selectableOnPage.every((id) => selectedIds.has(id));

  const toggleSelection = (id: number) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allSelected) selectableOnPage.forEach((id) => next.delete(id));
      else selectableOnPage.forEach((id) => next.add(id));
      return next;
    });
  };

  const resetPage = () => setPage(1);

  const resetFilters = () => {
    setQ("");
    setGender("");
    setIncomeGroup("");
    setAgeBand("");
    setCity("");
    setEducationLevel("");
    setPrimaryLanguage("");
    setMinLeadScore("");
    setHasKids("");
    setFacetSelections({});
    setPage(1);
  };

  const toggleFacetValue = (key: string, value: string) => {
    setFacetSelections((current) => {
      const existing = current[key] ?? [];
      const next = existing.includes(value)
        ? existing.filter((item) => item !== value)
        : [...existing, value];
      return { ...current, [key]: next };
    });
    resetPage();
  };

  const buySelected = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setMessage(null);
    const estimated = ids.length * creditsPerLead;
    if (
      !window.confirm(
        `Buy ${ids.length} lead(s) for ${estimated} credits? Wallet balance: ${wallet?.balance ?? 0}.`,
      )
    ) {
      return;
    }
    purchase.mutate(
      { shopId, leadIds: ids },
      {
        onSuccess: (result) => {
          setSelectedIds(new Set());
          setMessage({
            kind:
              result.purchased > 0 || result.creditsSpent === 0
                ? "success"
                : "error",
            text: `Purchased ${result.purchased} lead(s) · ${result.creditsSpent} credits spent · balance ${result.balanceAfter}`,
          });
        },
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const buyMatching = () => {
    const limit = Number(maxLeads);
    if (!Number.isFinite(limit) || limit < 1) {
      setMessage({ kind: "error", text: "Enter a valid number of leads to buy" });
      return;
    }
    if (
      !window.confirm(
        `Buy up to ${limit} matching lead(s) at ${creditsPerLead} credits each?`,
      )
    ) {
      return;
    }
    setMessage(null);
    purchase.mutate(
      { shopId, filters, maxLeads: limit },
      {
        onSuccess: (result) => {
          setSelectedIds(new Set());
          setMessage({
            kind: "success",
            text: `Purchased ${result.purchased} lead(s) · ${result.creditsSpent} credits spent · balance ${result.balanceAfter}`,
          });
        },
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const onImportFile = (file: File | undefined) => {
    if (!file) return;
    setImportResult("");
    importLeads.mutate(
      { file, dryRun: importDryRun },
      {
        onSuccess: (report) => {
          setImportResult(
            `Imported ${report.created} new, ${report.updated} updated, ${report.skipped} skipped (${report.rows_read} rows)${report.dry_run ? " · dry run" : ""}`,
          );
        },
        onError: (error) => setImportResult(`Import failed: ${error.message}`),
      },
    );
  };

  const columns = useMemo<ColumnDef<PlatformLeadCard>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAllOnPage}
            aria-label="Select all leads on page"
          />
        ),
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original;
          return (
            <input
              type="checkbox"
              disabled={row.purchased}
              checked={selectedIds.has(row.id)}
              onChange={() => toggleSelection(row.id)}
              aria-label={`Select ${row.displayName}`}
            />
          );
        },
      },
      {
        id: "lead",
        header: "Lead",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">
                {row.displayName}{" "}
                {row.purchased && <span className="badge mint">Owned</span>}
              </p>
              <p className="muted tiny">
                {[row.occupation, row.educationLevel, row.primaryLanguage]
                  .filter(Boolean)
                  .map(labelize)
                  .join(" · ") || row.sourceName || "—"}
              </p>
              {row.tags.length > 0 && (
                <div className="crm-tags">
                  {row.tags.slice(0, 4).map((tag) => (
                    <span className="tag-chip" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "profile",
        header: "Profile",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">
                {labelize(row.gender)}
                {row.ageBand ? ` · ${row.ageBand}` : ""}
              </p>
              <p className="muted tiny">
                {[labelize(row.incomeGroup), row.hasKids ? `${row.kidsCount} kid(s)` : "No kids"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          );
        },
      },
      {
        id: "location",
        header: "Location",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">{row.city || "—"}</p>
              <p className="muted tiny">
                {[row.state, row.geoTier ? labelize(row.geoTier) : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          );
        },
      },
      {
        id: "spend",
        header: "Purchase",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">{fmtMoney(row.purchaseTotalSpend)}</p>
              <p className="muted tiny">
                {row.purchaseOrderCount} orders · {labelize(row.purchaseFrequency)}
              </p>
            </div>
          );
        },
      },
      {
        id: "score",
        header: "Score",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <span className="badge">
                {row.leadScore} / {row.qualityScore}
              </span>
              <p className="muted tiny">
                {row.phoneVerified ? "Phone ✓ " : ""}
                {row.emailVerified ? "Email ✓ " : ""}
                {row.whatsappVerified ? "WA ✓" : ""}
              </p>
            </div>
          );
        },
      },
      {
        id: "contact",
        header: "Contact (locked)",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="tiny">{row.phoneHint || "—"}</p>
              <p className="muted tiny">{row.emailHint || "—"}</p>
            </div>
          );
        },
      },
    ],
    [allSelected, selectedIds, rows],
  );

  const facetEntries = (key: string) => facets?.facets?.[key] ?? [];

  return (
    <div className="lead-marketplace">
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Lead Marketplace</h2>
            <p className="muted small">
              {facets?.totalActive ?? total} active platform leads ·{" "}
              {creditsPerLead} credits per lead · wallet balance{" "}
              <strong>{wallet?.balance ?? 0}</strong>
            </p>
          </div>
          <div className="row-actions compact">
            <button className="btn tiny" type="button" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        </div>

        {message && <p className={`notice ${message.kind}`}>{message.text}</p>}

        <div className="lead-filter-grid">
          <input
            className="search compact"
            placeholder="Search name, city, tag, ref…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              resetPage();
            }}
          />
          <select
            value={gender}
            onChange={(e) => {
              setGender(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any gender</option>
            {(facets?.fields?.gender ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={ageBand}
            onChange={(e) => {
              setAgeBand(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any age band</option>
            {(facets?.fields?.age_band ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={incomeGroup}
            onChange={(e) => {
              setIncomeGroup(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any income</option>
            {(facets?.fields?.income_group ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any city</option>
            {(facets?.fields?.city ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={educationLevel}
            onChange={(e) => {
              setEducationLevel(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any education</option>
            {(facets?.fields?.education_level ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={primaryLanguage}
            onChange={(e) => {
              setPrimaryLanguage(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any language</option>
            {(facets?.fields?.primary_language ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} ({option.count})
              </option>
            ))}
          </select>
          <select
            value={hasKids}
            onChange={(e) => {
              setHasKids(e.target.value);
              resetPage();
            }}
          >
            <option value="">Kids: any</option>
            <option value="true">Has kids</option>
            <option value="false">No kids</option>
          </select>
          <select
            value={minLeadScore}
            onChange={(e) => {
              setMinLeadScore(e.target.value);
              resetPage();
            }}
          >
            <option value="">Any lead score</option>
            <option value="60">60+</option>
            <option value="75">75+</option>
            <option value="85">85+</option>
          </select>
        </div>

        <div className="lead-facet-groups">
          {FACET_GROUPS.map((key) => {
            const entries = facetEntries(key);
            if (!entries.length) return null;
            const selected = facetSelections[key] ?? [];
            return (
              <div className="lead-facet-group" key={key}>
                <span className="muted tiny">{labelize(key)}</span>
                <div className="crm-tags">
                  {entries.slice(0, 12).map((entry) => {
                    const active = selected.includes(entry.value);
                    return (
                      <button
                        key={entry.value}
                        type="button"
                        className={`tag-chip ${active ? "active" : ""}`}
                        onClick={() => toggleFacetValue(key, entry.value)}
                      >
                        {entry.label} ({entry.count})
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="lead-buy-bar">
          <span className="muted small">
            {selectedIds.size > 0
              ? `${selectedIds.size} selected · ${selectedIds.size * creditsPerLead} credits`
              : `${total} matching leads`}
          </span>
          <div className="row-actions compact">
            <button
              className="btn tiny primary"
              type="button"
              disabled={!selectedIds.size || purchase.isPending}
              onClick={buySelected}
            >
              {purchase.isPending ? "Buying…" : "Buy selected"}
            </button>
            <input
              className="search compact"
              style={{ width: 90 }}
              type="number"
              min={1}
              max={500}
              value={maxLeads}
              onChange={(e) => setMaxLeads(e.target.value)}
              aria-label="Max leads to buy from filters"
            />
            <button
              className="btn tiny"
              type="button"
              disabled={purchase.isPending || total === 0}
              onClick={buyMatching}
            >
              Buy up to N matching
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          loadingText="Loading marketplace…"
          emptyText="No platform leads match these filters yet."
          config={{
            showSerialNumber: false,
            enableFiltering: false,
            enableSorting: false,
            enableColumnVisibility: true,
            serverPagination: {
              totalItems: total,
              currentPage: page,
              pageSize: PAGE_SIZE,
              onPageChange: (nextPage) => setPage(nextPage),
            },
          }}
        />
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Import platform leads (ops)</h2>
            <p className="muted small">
              Upload a CSV to seed/upsert the global marketplace catalog. Requires
              settings permission.
            </p>
          </div>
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
            {importLeads.isPending ? "Importing…" : "Choose CSV…"}
          </button>
        </div>
        {importResult && <p className="notice">{importResult}</p>}
      </div>
    </div>
  );
}

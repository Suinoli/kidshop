import { useMemo, useState } from "react";
import { useConvertLead, usePurchasedLeads } from "@shopkid/api";
import type { PurchasedLead } from "@shopkid/schemas";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";

function labelize(value: string) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtMoney(value: number) {
  if (!value) return "—";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function PurchasedLeadsTab({ shopId }: { shopId: string }) {
  const PAGE_SIZE = 25;
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const { data: pageData, isLoading } = usePurchasedLeads(shopId, page, PAGE_SIZE);
  const convertLead = useConvertLead();

  const rows = pageData?.items ?? [];
  const total = pageData?.total ?? 0;

  const convert = (lead: PurchasedLead) => {
    if (lead.shopLeadId == null) {
      setMessage({ kind: "error", text: "This lead has no shop lead record" });
      return;
    }
    setMessage(null);
    convertLead.mutate(
      { shopId, leadId: String(lead.shopLeadId) },
      {
        onSuccess: (result) =>
          setMessage({
            kind: "success",
            text: `${result.lead.name} converted to a customer`,
          }),
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const columns = useMemo<ColumnDef<PurchasedLead>[]>(
    () => [
      {
        id: "lead",
        header: "Lead",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">{row.name}</p>
              <p className="muted tiny">
                {[row.occupation, row.educationLevel, row.primaryLanguage]
                  .filter(Boolean)
                  .map(labelize)
                  .join(" · ") || row.sourceName || "—"}
              </p>
            </div>
          );
        },
      },
      {
        id: "contact",
        header: "Unlocked contact",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">{row.phone || "—"}</p>
              <p className="tiny">{row.email || "—"}</p>
              <p className="muted tiny">
                {row.whatsapp ? `WhatsApp ${row.whatsapp}` : ""}
                {Object.entries(row.consentChannels)
                  .filter(([, allowed]) => allowed)
                  .map(([channel]) => channel)
                  .join(", ")}
              </p>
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
                {[labelize(row.incomeGroup), row.city].filter(Boolean).join(" · ")}
              </p>
            </div>
          );
        },
      },
      {
        id: "spend",
        header: "Spend",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="strong">{fmtMoney(row.purchaseTotalSpend)}</p>
              <p className="muted tiny">
                {row.purchaseOrderCount} orders · score {row.leadScore}
              </p>
            </div>
          );
        },
      },
      {
        id: "purchased",
        header: "Purchased",
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="tiny">{fmtDate(row.purchasedAt)}</p>
              <p className="muted tiny">{row.creditsSpent} credits</p>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="row-actions compact">
              <button
                className="btn tiny primary"
                type="button"
                disabled={convertLead.isPending || row.shopLeadId == null}
                onClick={(event) => {
                  event.stopPropagation();
                  convert(row);
                }}
              >
                Convert
              </button>
            </div>
          );
        },
      },
    ],
    [convertLead.isPending],
  );

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <h2>Purchased Leads</h2>
          <p className="muted small">
            {total} lead(s) bought from the marketplace · contacts are unlocked
            for your shop.
          </p>
        </div>
      </div>
      {message && <p className={`notice ${message.kind}`}>{message.text}</p>}
      <DataTable
        columns={columns}
        data={rows}
        isLoading={isLoading}
        loadingText="Loading purchased leads…"
        emptyText="No purchased leads yet. Visit the Lead Marketplace to buy audiences."
        config={{
          showSerialNumber: true,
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
  );
}

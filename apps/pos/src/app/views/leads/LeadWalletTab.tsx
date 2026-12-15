import { useMemo, useState } from "react";
import {
  useLeadWallet,
  useLeadWalletLedger,
  useTopupLeadWallet,
} from "@shopkid/api";
import type { LeadCreditLedger } from "@shopkid/schemas";
import { DataTable } from "@shopkid/ui";
import type { ColumnDef } from "@tanstack/react-table";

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

export function LeadWalletTab({ shopId }: { shopId: string }) {
  const [credits, setCredits] = useState("100");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const { data: wallet, isLoading: walletLoading } = useLeadWallet(shopId);
  const { data: ledger, isLoading: ledgerLoading } = useLeadWalletLedger(shopId);
  const topup = useTopupLeadWallet();

  const submitTopup = () => {
    const amount = Number(credits);
    if (!Number.isFinite(amount) || amount < 1) {
      setMessage({ kind: "error", text: "Enter a positive credit amount" });
      return;
    }
    setMessage(null);
    topup.mutate(
      { shopId, credits: Math.floor(amount), note: note.trim() },
      {
        onSuccess: (result) => {
          setNote("");
          setMessage({
            kind: "success",
            text: `Added ${Math.floor(amount)} credits · new balance ${result.balance}`,
          });
        },
        onError: (error) => setMessage({ kind: "error", text: error.message }),
      },
    );
  };

  const columns = useMemo<ColumnDef<LeadCreditLedger>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "When",
        cell: (info) => fmtDateTime(info.getValue<string | null>()),
      },
      {
        accessorKey: "reason",
        header: "Reason",
        cell: (info) => (
          <span className="badge">{info.getValue<string>().replaceAll("_", " ")}</span>
        ),
      },
      {
        accessorKey: "delta",
        header: "Credits",
        cell: (info) => {
          const delta = info.getValue<number>();
          return (
            <span className={`strong ${delta < 0 ? "text-danger" : "text-success"}`}>
              {delta > 0 ? `+${delta}` : delta}
            </span>
          );
        },
      },
      { accessorKey: "balanceAfter", header: "Balance after" },
      { accessorKey: "note", header: "Note" },
      {
        id: "ref",
        header: "Ref",
        cell: (info) => {
          const row = info.row.original;
          return row.refType ? `${row.refType} #${row.refId}` : "—";
        },
      },
    ],
    [],
  );

  return (
    <div className="lead-wallet">
      <div className="stat-row lead-wallet-stats">
        <div className="stat">
          <p className="muted small">Credit balance</p>
          <p className="stat-value">{walletLoading ? "…" : wallet?.balance ?? 0}</p>
        </div>
        <div className="stat">
          <p className="muted small">Ledger entries</p>
          <p className="stat-value">{ledger?.length ?? 0}</p>
        </div>
        <div className="stat">
          <p className="muted small">Last movement</p>
          <p className="stat-value small">
            {ledger && ledger.length > 0
              ? `${ledger[0].delta > 0 ? "+" : ""}${ledger[0].delta}`
              : "—"}
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Add credits</h2>
            <p className="muted small">
              Credits are spent on Lead Marketplace purchases. (Phase 1 grants
              credits directly; a payment provider will be wired later.)
            </p>
          </div>
        </div>
        {message && <p className={`notice ${message.kind}`}>{message.text}</p>}
        <div className="inline-fields">
          <label>
            <span className="muted tiny">Credits</span>
            <input
              type="number"
              min={1}
              max={100000}
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </label>
          <label>
            <span className="muted tiny">Note</span>
            <input
              placeholder="e.g. Starter pack"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            className="btn primary"
            type="button"
            disabled={topup.isPending}
            onClick={submitTopup}
          >
            {topup.isPending ? "Adding…" : "Add credits"}
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Credit ledger</h2>
        </div>
        <DataTable
          columns={columns}
          data={ledger ?? []}
          isLoading={ledgerLoading}
          loadingText="Loading ledger…"
          emptyText="No credit movements yet."
          config={{
            showSerialNumber: true,
            enableFiltering: false,
            enableSorting: true,
            enableColumnVisibility: true,
          }}
        />
      </div>
    </div>
  );
}

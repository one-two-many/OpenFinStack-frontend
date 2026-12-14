import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  confirmSimpleFINSync,
  getCategories,
  getLinkedSimpleFINAccounts,
  previewSimpleFINSync,
  type Category,
  type LinkedSimpleFINAccount,
  type SimpleFINConfirmResponse,
  type SimpleFINPreviewResponse,
  type SimpleFINPreviewTransaction,
} from "../services/api";
import CategorySelector from "./csv-import/CategorySelector";
import { Button } from "./ui/button";
import { AlertCircle, CheckCircle2, Download, RefreshCw, X } from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSynced: () => void;
}

const CUSTOM = "custom" as const;

const RANGES: { label: string; value: number | null | typeof CUSTOM }[] = [
  { label: "Since each account's last sync", value: null },
  { label: "Last 30 days", value: 30 },
  { label: "Last 90 days", value: 90 },
  { label: "Last 180 days", value: 180 },
  { label: "Custom range…", value: CUSTOM },
];

const todayStr = () => new Date().toISOString().slice(0, 10);

const PAGE_SIZE = 50;

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const selectClass =
  "flex h-9 rounded-lg border border-border bg-secondary px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const detailOf = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: { detail?: string } } };
  return e.response?.data?.detail || fallback;
};

export default function SimpleFINSyncModal({ isOpen, onClose, onSynced }: Props) {
  const [rangeIndex, setRangeIndex] = useState(0);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [linked, setLinked] = useState<LinkedSimpleFINAccount[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [ignoreSynced, setIgnoreSynced] = useState(false);
  const [preview, setPreview] = useState<SimpleFINPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Per-row review state, all keyed by SimpleFIN transaction id
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [categoryMappings, setCategoryMappings] = useState<Record<string, number | null>>({});
  const [typeOverrides, setTypeOverrides] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);

  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<SimpleFINConfirmResponse | null>(null);

  const rangeValue = RANGES[rangeIndex].value;
  const isCustom = rangeValue === CUSTOM;
  const days = isCustom ? null : rangeValue;
  const dateRange = useMemo(
    () => (isCustom ? { start_date: startDate || null, end_date: endDate || null } : { days }),
    [isCustom, startDate, endDate, days],
  );
  const customInvalid = isCustom && (!(startDate || endDate) || (!!startDate && !!endDate && startDate > endDate));

  const accountIds = useMemo(
    () => linked.filter((a) => selected.has(a.account_id)).map((a) => a.account_id),
    [linked, selected],
  );

  // Any change to the selection invalidates the preview, so Import always matches what was fetched.
  const resetPreview = () => {
    setPreview(null);
    setError("");
  };

  const loadPreview = useCallback(async (refresh = false) => {
    setLoading(true);
    setError("");
    setPreview(null);
    try {
      const data = await previewSimpleFINSync({
        ...dateRange,
        account_ids: accountIds,
        ignore_synced: ignoreSynced,
        refresh,
      });
      setPreview(data);
      setPage(1);
      setTypeOverrides({});
      // Duplicates are skipped by the server; possible duplicates start unchecked for review.
      setExcluded(
        new Set(
          data.transactions
            .filter((t) => t.is_duplicate || t.possible_duplicate)
            .map((t) => t.simplefin_id),
        ),
      );
      const seeded: Record<string, number | null> = {};
      data.transactions.forEach((t) => {
        if (t.suggested_category_id !== null) seeded[t.simplefin_id] = t.suggested_category_id;
      });
      setCategoryMappings(seeded);
    } catch (err) {
      setError(detailOf(err, "Failed to fetch transactions from SimpleFIN"));
    } finally {
      setLoading(false);
    }
  }, [dateRange, accountIds, ignoreSynced]);

  useEffect(() => {
    if (!isOpen) return;
    setResult(null);
    setPreview(null);
    setError("");
    getCategories().then(setCategories).catch(() => {});
    // Local lookup only: opening the modal never calls SimpleFIN. Fetching is an explicit step.
    getLinkedSimpleFINAccounts()
      .then((rows) => {
        setLinked(rows);
        setSelected(new Set(rows.map((r) => r.account_id)));
      })
      .catch((err) => setError(detailOf(err, "Could not load linked accounts")));
  }, [isOpen]);

  const transactions = preview?.transactions ?? [];
  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
  const pageRows = transactions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const importCount = useMemo(
    () => transactions.filter((t) => !excluded.has(t.simplefin_id) && !t.is_duplicate).length,
    [transactions, excluded],
  );

  const toggle = (id: string, checked: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleConfirm = async () => {
    setImporting(true);
    setError("");
    try {
      const res = await confirmSimpleFINSync({
        ...dateRange,
        account_ids: accountIds,
        ignore_synced: ignoreSynced,
        category_mappings: categoryMappings,
        type_overrides: typeOverrides,
        excluded_ids: Array.from(excluded),
        skip_duplicates: true,
      });
      setResult(res);
      onSynced();
    } catch (err) {
      setError(detailOf(err, "Failed to import transactions"));
    } finally {
      setImporting(false);
    }
  };

  if (!isOpen) return null;

  const renderAmount = (t: SimpleFINPreviewTransaction, type: string) => {
    const isOutflow =
      type === "expense" ||
      ((type === "transfer" || type === "card_payment") && t.original_amount < 0);
    return (
      <span
        className={`font-mono text-sm font-semibold whitespace-nowrap ${
          isOutflow ? "text-destructive" : "text-profit"
        }`}
      >
        {isOutflow ? "−" : "+"}${t.amount.toFixed(2)}
      </span>
    );
  };

  // Portal to <body>: parents using animate-fade-up keep a transform, which would otherwise
  // trap this `fixed` overlay inside the page header and put it behind later sections.
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-card border border-border rounded-2xl p-6 w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium mb-1">
              SimpleFIN
            </p>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Sync bank transactions
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-profit/5 border border-profit/15">
              <CheckCircle2 className="w-5 h-5 text-profit mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Imported {result.created} transaction{result.created === 1 ? "" : "s"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {result.skipped} skipped · {result.already_imported} already imported
                  {result.errors > 0 ? ` · ${result.errors} failed` : ""}
                </p>
              </div>
            </div>
            {!result.coverage_updated && (
              <p className="text-xs text-yellow-400">
                SimpleFIN reported errors, so these dates aren't marked as synced and will be
                fetched again next time.
              </p>
            )}
            {result.simplefin_errors.length > 0 && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive space-y-1">
                {result.simplefin_errors.map((m, i) => (
                  <p key={i}>{m}</p>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4 mb-4">
              <div className="flex items-center gap-3 flex-wrap">
                <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                  Range
                </label>
                <select
                  className={selectClass}
                  value={rangeIndex}
                  disabled={loading || importing}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setRangeIndex(idx);
                    resetPreview();
                    if (RANGES[idx].value === CUSTOM && !endDate) setEndDate(todayStr());
                  }}
                >
                  {RANGES.map((r, i) => (
                    <option key={r.label} value={i}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {isCustom && (
                  <>
                    <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                      From
                    </label>
                    <input
                      type="date"
                      className={`${selectClass} font-mono`}
                      value={startDate}
                      max={endDate || todayStr()}
                      disabled={loading || importing}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        resetPreview();
                      }}
                    />
                    <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                      To
                    </label>
                    <input
                      type="date"
                      className={`${selectClass} font-mono`}
                      value={endDate}
                      min={startDate || undefined}
                      max={todayStr()}
                      disabled={loading || importing}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        resetPreview();
                      }}
                    />
                  </>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                    Accounts
                  </label>
                  {linked.length > 1 && (
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline"
                      disabled={loading || importing}
                      onClick={() => {
                        setSelected(
                          selected.size === linked.length
                            ? new Set()
                            : new Set(linked.map((a) => a.account_id)),
                        );
                        resetPreview();
                      }}
                    >
                      {selected.size === linked.length ? "Clear all" : "Select all"}
                    </button>
                  )}
                </div>
                {linked.length === 0 && !error ? (
                  <p className="text-sm text-muted-foreground">
                    No accounts are linked to SimpleFIN yet. Link them in Settings first.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2">
                    {linked.map((a) => (
                      <label
                        key={a.account_id}
                        className={`flex items-start gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                          selected.has(a.account_id)
                            ? "border-primary/40 bg-primary/5"
                            : "border-border bg-secondary/40 hover:bg-secondary/70"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 rounded border-border accent-primary"
                          checked={selected.has(a.account_id)}
                          disabled={loading || importing}
                          onChange={(e) => {
                            setSelected((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(a.account_id);
                              else next.delete(a.account_id);
                              return next;
                            });
                            resetPreview();
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm text-foreground truncate">{a.name}</span>
                          <span className="block text-xs text-muted-foreground font-mono">
                            {a.synced_to ? `Synced through ${fmtDate(a.synced_to)}` : "Never synced"}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    className="rounded border-border accent-primary"
                    checked={ignoreSynced}
                    disabled={loading || importing}
                    onChange={(e) => {
                      setIgnoreSynced(e.target.checked);
                      resetPreview();
                    }}
                  />
                  Re-fetch dates already synced
                </label>
                <div className="flex items-center gap-3">
                  {preview && (
                    <span className="text-xs text-muted-foreground font-mono">
                      {preview.start_date} → {preview.end_date}
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant={preview ? "outline" : "default"}
                    onClick={() => loadPreview(!!preview)}
                    disabled={loading || importing || customInvalid || accountIds.length === 0}
                    className="gap-1.5"
                  >
                    {preview ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" /> Refresh
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" /> Fetch transactions
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {preview && (
                <ul className="rounded-lg bg-secondary/40 border border-border divide-y divide-border">
                  {preview.accounts.map((a) => (
                    <li
                      key={a.account_id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <span className="text-foreground truncate">{a.name}</span>
                      <span className="text-muted-foreground font-mono text-right">
                        {a.up_to_date
                          ? "Already synced for this range"
                          : a.fetch_ranges
                              .map((r) => `${fmtDate(r.start)} → ${fmtDate(r.end)}`)
                              .join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {error && (
              <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive mb-4">
                {error}
              </div>
            )}

            {preview && preview.errors.length > 0 && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 mb-4">
                <AlertCircle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                <div className="text-xs text-yellow-400 space-y-1">
                  {preview.errors.map((m, i) => (
                    <p key={i}>{m}</p>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto min-h-[200px]">
              {loading ? (
                <div className="flex items-center gap-3 text-muted-foreground py-10 justify-center">
                  <div className="w-5 h-5 border-2 border-border border-t-primary rounded-full animate-spin" />
                  <span className="text-sm">Fetching from SimpleFIN…</span>
                </div>
              ) : preview && transactions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {preview.accounts.every((a) => a.up_to_date)
                      ? "Everything in this range is already synced"
                      : "No new transactions"}
                    {preview.already_imported > 0
                      ? ` (${preview.already_imported} already imported)`
                      : ""}
                  </p>
                </div>
              ) : preview ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-4 px-4 py-2.5 rounded-lg bg-secondary/50 text-sm flex-wrap">
                    <span className="text-foreground font-medium">
                      {transactions.length} new transactions
                    </span>
                    {preview.duplicate_count > 0 && (
                      <span className="text-yellow-400">
                        {preview.duplicate_count} duplicates
                      </span>
                    )}
                    {preview.already_imported > 0 && (
                      <span className="text-muted-foreground">
                        {preview.already_imported} already imported
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-secondary/60">
                          <th className="px-3 py-2.5 w-9" />
                          <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-widest text-muted-foreground">Date</th>
                          <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-widest text-muted-foreground">Description</th>
                          <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-widest text-muted-foreground">Amount</th>
                          <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-widest text-muted-foreground">Type</th>
                          <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-widest text-muted-foreground min-w-[180px]">Category</th>
                          <th className="px-3 py-2.5 text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {pageRows.map((t) => {
                          const type = typeOverrides[t.simplefin_id] ?? t.type;
                          const isExcluded = excluded.has(t.simplefin_id);
                          return (
                            <tr
                              key={t.simplefin_id + t.account_id}
                              className={`transition-colors ${
                                t.is_duplicate
                                  ? "bg-yellow-500/5"
                                  : isExcluded
                                    ? "opacity-50"
                                    : "hover:bg-secondary/30"
                              }`}
                            >
                              <td className="px-3 py-2.5">
                                <input
                                  type="checkbox"
                                  className="rounded border-border accent-primary"
                                  checked={!isExcluded && !t.is_duplicate}
                                  disabled={t.is_duplicate}
                                  onChange={(e) => toggle(t.simplefin_id, e.target.checked)}
                                />
                              </td>
                              <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                                {new Date(t.date).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </td>
                              <td className="px-3 py-2.5 max-w-[260px]">
                                <p className="text-foreground truncate" title={t.description}>
                                  {t.description}
                                </p>
                                <p className="text-xs text-muted-foreground truncate">
                                  {t.account_name}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-right">{renderAmount(t, type)}</td>
                              <td className="px-3 py-2.5">
                                <select
                                  value={type}
                                  disabled={t.is_duplicate}
                                  onChange={(e) =>
                                    setTypeOverrides((prev) => ({
                                      ...prev,
                                      [t.simplefin_id]: e.target.value,
                                    }))
                                  }
                                  className="text-xs rounded-md border border-border bg-secondary text-foreground px-2 py-1 focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60"
                                >
                                  <option value="income">Income</option>
                                  <option value="expense">Expense</option>
                                  <option value="transfer">Transfer</option>
                                  <option value="card_payment">Card Payment</option>
                                  <option value="refund">Refund</option>
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <CategorySelector
                                  categories={categories}
                                  selectedCategoryId={categoryMappings[t.simplefin_id] ?? null}
                                  suggestedCategoryName={t.suggested_category ?? undefined}
                                  onChange={(id) =>
                                    setCategoryMappings((prev) => ({
                                      ...prev,
                                      [t.simplefin_id]: id,
                                    }))
                                  }
                                  disabled={t.is_duplicate}
                                />
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {t.is_duplicate ? (
                                  <span className="inline-flex text-[10px] px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 whitespace-nowrap">
                                    Duplicate
                                  </span>
                                ) : t.possible_duplicate ? (
                                  <span
                                    className="inline-flex text-[10px] px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 whitespace-nowrap"
                                    title="Same day and amount as an existing transaction"
                                  >
                                    Possible duplicate
                                  </span>
                                ) : type === "transfer" ? (
                                  <span className="inline-flex text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 whitespace-nowrap">
                                    Transfer
                                    {t.transfer_target_account ? ` → ${t.transfer_target_account}` : ""}
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-3 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                      >
                        Previous
                      </Button>
                      <span className="text-sm text-muted-foreground">
                        {page} / {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                      >
                        Next
                      </Button>
                    </div>
                  )}
                </div>
              ) : !error ? (
                <p className="text-sm text-muted-foreground text-center py-16 px-6">
                  Choose a range and the accounts to sync, then press Fetch. Dates an account has
                  already synced are skipped.
                  {isCustom && " Leave “From” empty to use the 30 days before “To”."}
                </p>
              ) : null}
            </div>

            <div className="flex gap-3 justify-end pt-4 mt-4 border-t border-border">
              <Button variant="outline" size="sm" onClick={onClose} disabled={importing}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirm}
                disabled={importing || loading || importCount === 0}
                className="gap-1.5"
              >
                {importing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                    Importing…
                  </>
                ) : (
                  `Import ${importCount} transaction${importCount === 1 ? "" : "s"}`
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

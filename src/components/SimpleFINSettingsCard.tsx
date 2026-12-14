import { useCallback, useEffect, useMemo, useState } from "react";
import {
  connectSimpleFIN,
  disconnectSimpleFIN,
  getAccounts,
  getSimpleFINAccounts,
  getSimpleFINStatus,
  mapSimpleFINAccount,
  type Account,
  type SimpleFINAccount,
  type SimpleFINStatus,
} from "../services/api";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Search,
  Unlink,
  Users,
} from "lucide-react";

interface Props {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const detailOf = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: { detail?: string } } };
  return e.response?.data?.detail || fallback;
};

// Banks often put the last digits in the account name, e.g. "Total Checking (…1234)".
// SimpleFIN does not return account numbers, so this matches against the name only.
const matchesLast4 = (sf: SimpleFINAccount, last4: string): boolean =>
  [sf.name, sf.org_name].some((text) =>
    (text.match(/\d+/g) ?? []).some((digits) => digits.endsWith(last4)),
  );

const selectClass =
  "flex h-9 w-full rounded-lg border border-border bg-secondary px-3 py-1 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 disabled:cursor-not-allowed";

export default function SimpleFINSettingsCard({ onSuccess, onError }: Props) {
  const [status, setStatus] = useState<SimpleFINStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [formError, setFormError] = useState("");

  const [sfAccounts, setSfAccounts] = useState<SimpleFINAccount[]>([]);
  const [sfErrors, setSfErrors] = useState<string[]>([]);
  const [localAccounts, setLocalAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [last4, setLast4] = useState("");

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError("");
    try {
      const [sf, local] = await Promise.all([
        getSimpleFINAccounts(),
        getAccounts(),
      ]);
      setSfAccounts(sf.accounts);
      setSfErrors(sf.errors);
      setLocalAccounts(local.filter((a) => !a.is_self_managed));
    } catch (err) {
      setAccountsError(detailOf(err, "Could not load SimpleFIN accounts"));
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const s = await getSimpleFINStatus();
      setStatus(s);
      if (s.connected) await loadAccounts();
    } catch {
      setStatus({ connected: false, last_synced_at: null, last_error: null });
    } finally {
      setLoading(false);
    }
  }, [loadAccounts]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleConnect = async () => {
    if (!token.trim()) {
      setFormError("Setup token is required");
      return;
    }
    setConnecting(true);
    setFormError("");
    try {
      await connectSimpleFIN(token.trim());
      setToken("");
      onSuccess("SimpleFIN connected");
      setLoading(true);
      await loadStatus();
    } catch (err) {
      setFormError(detailOf(err, "Failed to connect SimpleFIN"));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (
      !confirm(
        "Disconnect SimpleFIN? Account links are removed; imported transactions are kept.",
      )
    )
      return;
    try {
      await disconnectSimpleFIN();
      setStatus({ connected: false, last_synced_at: null, last_error: null });
      setSfAccounts([]);
      setSfErrors([]);
      onSuccess("SimpleFIN disconnected");
    } catch (err) {
      onError(detailOf(err, "Failed to disconnect"));
    }
  };

  const handleMap = async (sf: SimpleFINAccount, value: string) => {
    setSavingId(sf.simplefin_account_id);
    try {
      await mapSimpleFINAccount(
        sf.simplefin_account_id,
        value === "" ? null : Number(value),
      );
      await loadAccounts();
    } catch (err) {
      onError(detailOf(err, "Failed to update account link"));
    } finally {
      setSavingId(null);
    }
  };

  const connected = status?.connected ?? false;
  // Filter locally: listing accounts calls SimpleFIN, which rate-limits requests.
  const filterActive = last4.length === 4;
  const visibleAccounts = useMemo(
    () => (filterActive ? sfAccounts.filter((sf) => matchesLast4(sf, last4)) : sfAccounts),
    [sfAccounts, last4, filterActive],
  );

  return (
    <Card className="animate-fade-up animate-fade-up-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>SimpleFIN Bank Sync</CardTitle>
          {!loading && (
            <div
              className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${
                connected
                  ? "bg-profit/10 text-profit border border-profit/20"
                  : "bg-muted text-muted-foreground border border-border"
              }`}
            >
              <div
                className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-profit animate-pulse" : "bg-muted-foreground"}`}
              />
              {connected ? "Connected" : "Disconnected"}
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Pull transactions straight from your bank through SimpleFIN Bridge
          instead of uploading CSVs.
        </p>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-4">
            <div className="w-4 h-4 border-2 border-border border-t-primary rounded-full animate-spin" />
            <span className="text-sm">Loading…</span>
          </div>
        ) : !connected ? (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-secondary/50 border border-border">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
                How to connect
              </p>
              <ol className="space-y-2 text-sm text-foreground">
                {[
                  <span key="1">
                    Sign in at{" "}
                    <a
                      href="https://bridge.simplefin.org/simplefin"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline underline-offset-4 inline-flex items-center gap-1"
                    >
                      bridge.simplefin.org <ExternalLink className="w-3 h-3" />
                    </a>{" "}
                    and link your banks
                  </span>,
                  <span key="2">Create a new app connection (setup token)</span>,
                  <span key="3">
                    Paste the token below. It can be used only once.
                  </span>,
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs flex items-center justify-center font-semibold shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                SimpleFIN Setup Token
              </label>
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && token.trim()) handleConnect();
                }}
                placeholder="Paste your setup token here"
                className="font-mono text-sm"
              />
            </div>

            {formError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
                <p className="text-sm text-destructive">{formError}</p>
              </div>
            )}

            <Button
              onClick={handleConnect}
              disabled={connecting || !token.trim()}
              className="gap-2"
            >
              {connecting ? (
                <>
                  <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  Connecting…
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" />
                  Connect SimpleFIN
                </>
              )}
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start gap-3 p-4 rounded-xl bg-profit/5 border border-profit/15">
              <CheckCircle2 className="w-5 h-5 text-profit mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Successfully connected
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {status?.last_synced_at
                    ? `Last synced ${new Date(status.last_synced_at).toLocaleString()}`
                    : "Not synced yet"}
                </p>
              </div>
            </div>

            {status?.last_error && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-sm text-destructive">
                  Last sync error: {status.last_error}
                </p>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                Link accounts
              </p>
              <p className="text-xs text-muted-foreground">
                Choose which Finance Tracker account receives each bank
                account's transactions. Unlinked accounts are ignored. Accounts
                already linked by another user are hidden.
              </p>

              {accountsLoading && sfAccounts.length === 0 ? (
                <div className="flex items-center gap-3 text-muted-foreground py-2">
                  <div className="w-4 h-4 border-2 border-border border-t-primary rounded-full animate-spin" />
                  <span className="text-sm">Loading accounts…</span>
                </div>
              ) : accountsError ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive">
                    {accountsError}
                  </div>
                  <Button variant="outline" size="sm" onClick={loadAccounts}>
                    Retry
                  </Button>
                </div>
              ) : (
                <>
                  {sfErrors.length > 0 && (
                    <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive space-y-1">
                      {sfErrors.map((m, i) => (
                        <p key={i}>{m}</p>
                      ))}
                    </div>
                  )}
                  {sfAccounts.length > 0 && (
                    <div className="space-y-1.5">
                      <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                        Find by last 4 digits
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <Input
                          value={last4}
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="1234"
                          className="pl-9 font-mono"
                          onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))}
                        />
                      </div>
                      {filterActive && (
                        <p className="text-xs text-muted-foreground">
                          Showing {visibleAccounts.length} of {sfAccounts.length} · matched on the
                          account name, as SimpleFIN doesn't share account numbers.
                        </p>
                      )}
                    </div>
                  )}
                  <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                    {visibleAccounts.map((sf) => {
                      const byOther = sf.status === "synced_by_other";
                      return (
                        <li
                          key={sf.simplefin_account_id}
                          className="px-4 py-3 bg-secondary/40 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm text-foreground font-medium truncate">
                                {sf.name}
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                {sf.org_name}
                              </p>
                            </div>
                            {sf.balance !== null && (
                              <span className="font-mono text-sm text-foreground shrink-0">
                                {sf.balance.toLocaleString("en-US", {
                                  style: "currency",
                                  currency: sf.currency.length === 3 ? sf.currency : "USD",
                                })}
                              </span>
                            )}
                          </div>
                          {byOther ? (
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Users className="w-3.5 h-3.5" />
                              Already synced by a household member
                              {sf.account_name ? ` (${sf.account_name})` : ""}
                            </p>
                          ) : (
                            <select
                              className={selectClass}
                              value={sf.account_id ?? ""}
                              disabled={savingId === sf.simplefin_account_id}
                              onChange={(e) => handleMap(sf, e.target.value)}
                            >
                              <option value="">Not linked</option>
                              {localAccounts.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                  {a.household_name ? ` · ${a.household_name}` : ""}
                                </option>
                              ))}
                            </select>
                          )}
                        </li>
                      );
                    })}
                    {visibleAccounts.length === 0 && (
                      <li className="px-4 py-6 text-sm text-muted-foreground text-center">
                        {filterActive && sfAccounts.length > 0
                          ? `No account names end in ${last4}`
                          : "No accounts returned by SimpleFIN"}
                      </li>
                    )}
                  </ul>
                </>
              )}
            </div>

            <Button
              variant="destructive"
              size="sm"
              onClick={handleDisconnect}
              className="gap-2"
            >
              <Unlink className="w-3.5 h-3.5" /> Disconnect
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

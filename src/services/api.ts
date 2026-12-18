import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "";

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  },
);

// Password reset
export const requestPasswordReset = async (email: string): Promise<void> => {
  await api.post("/api/v1/auth/forgot-password", { email });
};

export const resetPassword = async (
  token: string,
  newPassword: string,
): Promise<void> => {
  await api.post("/api/v1/auth/reset-password", {
    token,
    new_password: newPassword,
  });
};

// Types
export interface Account {
  id: number;
  name: string;
  account_type: string;
  currency: string;
  current_balance: number | string; // Can be string from API (Decimal serialized as string)
  default_parser?: string;
  bank_name?: string;
  account_number_last4?: string;
  created_at: string;
  // CD + HYSA fields
  interest_rate?: number | null;
  maturity_date?: string | null;
  term_months?: number | null;
  inception_date?: string | null;
  is_self_managed?: boolean;
  // Latest date the listed balance is known correct (null for credit cards).
  balance_as_of_date?: string | null;
  // Household / shared-ownership
  household_id?: number | null;
  household_name?: string | null;
  creator_user_id?: number | null;
  creator_username?: string | null;
}

export interface AccountCreate {
  name: string;
  account_type: string;
  currency?: string;
  initial_balance?: number;
  default_parser?: string;
  bank_name?: string;
  account_number_last4?: string;
  household_id?: number | null;
  // CD + HYSA fields
  interest_rate?: number;
  maturity_date?: string;
  term_months?: number;
  inception_date?: string;
  is_self_managed?: boolean;
}

export interface AccountUpdate {
  name?: string;
  account_type?: string;
  default_parser?: string;
  bank_name?: string;
  account_number_last4?: string;
  household_id?: number | null;
  // CD + HYSA fields
  interest_rate?: number;
  maturity_date?: string;
  term_months?: number;
  inception_date?: string;
  is_self_managed?: boolean;
}

export interface TransactionImportResult {
  row_number: number;
  status: string;
  message?: string;
}

export interface ImportResult {
  total_rows: number;
  created: number;
  skipped: number;
  errors: number;
  categories_created: string[];
  results: TransactionImportResult[];
}

export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  is_global: boolean;
  user_id: number;
}

// Import new types
import type {
  Parser,
  ParserDetectionResponse,
  ImportPreviewResponse,
  ImportConfirmRequest,
  ImportConfirmResponse,
} from "../types/csv";

// Re-export Parser type for other components
export type { Parser } from "../types/csv";

// Account API
export const getAccounts = async (): Promise<Account[]> => {
  const response = await api.get("/api/v1/accounts");
  return response.data;
};

export const createAccount = async (data: AccountCreate): Promise<Account> => {
  const response = await api.post("/api/v1/accounts", data);
  return response.data;
};

export const updateAccount = async (
  accountId: number,
  data: AccountUpdate,
): Promise<Account> => {
  const response = await api.patch(`/api/v1/accounts/${accountId}`, data);
  return response.data;
};

export const deleteAccount = async (accountId: number): Promise<void> => {
  await api.delete(`/api/v1/accounts/${accountId}`);
};

// Transaction CSV Import API
export const uploadCSV = async (
  file: File,
  accountId: number,
  skipDuplicates: boolean = true,
): Promise<ImportResult> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("account_id", accountId.toString());
  formData.append("skip_duplicates", skipDuplicates.toString());

  const response = await api.post("/api/v1/transactions/import-csv", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
};

// Parser API
export const listParsers = async (): Promise<Parser[]> => {
  const response = await api.get("/api/v1/parsers");
  return response.data;
};

export const detectParser = async (
  file: File,
): Promise<ParserDetectionResponse> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post("/api/v1/parsers/detect", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
};

export const previewCSVImport = async (
  file: File,
  accountId: number,
  parserName?: string,
): Promise<ImportPreviewResponse> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("account_id", accountId.toString());
  if (parserName) {
    formData.append("parser_name", parserName);
  }

  const response = await api.post(
    "/api/v1/transactions/import-csv/preview",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );
  return response.data;
};

export const confirmCSVImport = async (
  request: ImportConfirmRequest,
): Promise<ImportConfirmResponse> => {
  const response = await api.post(
    "/api/v1/transactions/import-csv/confirm",
    request,
  );
  return response.data;
};

// Category API
export interface CategoryCreate {
  name: string;
  color?: string;
  icon?: string;
  is_global?: boolean;
}

export interface CategoryUpdate {
  name?: string;
  color?: string;
  icon?: string;
}

export const getCategories = async (): Promise<Category[]> => {
  const response = await api.get("/api/v1/categories");
  return response.data;
};

export const createCategory = async (
  data: CategoryCreate,
): Promise<Category> => {
  const response = await api.post("/api/v1/categories", data);
  return response.data;
};

export const updateCategory = async (
  categoryId: number,
  data: CategoryUpdate,
): Promise<Category> => {
  const response = await api.patch(`/api/v1/categories/${categoryId}`, data);
  return response.data;
};

export const deleteCategory = async (categoryId: number): Promise<void> => {
  await api.delete(`/api/v1/categories/${categoryId}`);
};

// Analytics API
export interface SankeyNode {
  name: string;
  type: "income" | "cashflow" | "expense" | "surplus";
  color?: string;
}

export interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

export interface SankeySummary {
  total_income: number;
  total_expenses: number;
  net_savings: number;
  period: {
    start_date: string;
    end_date: string;
  };
}

export interface SankeyData {
  nodes: SankeyNode[];
  links: SankeyLink[];
  summary: SankeySummary;
}

export const getSankeyData = async (
  startDate?: string,
  endDate?: string,
  includeTransfers: boolean = false,
  householdId?: number | null,
): Promise<SankeyData> => {
  const params = new URLSearchParams();
  if (startDate) params.append("start_date", startDate);
  if (endDate) params.append("end_date", endDate);
  params.append("include_transfers", includeTransfers.toString());
  if (householdId) params.append("household_id", householdId.toString());

  const response = await api.get(
    `/api/v1/analytics/sankey?${params.toString()}`,
  );
  return response.data;
};

export interface DashboardTransaction {
  id: number;
  account_name: string;
  transaction_type: "income" | "expense" | "transfer" | "card_payment" | "refund";
  amount: number;
  description: string;
  transaction_date: string;
  category_name: string | null;
  category_color: string | null;
}

export interface DashboardSummary {
  total_balance: number;
  month_income: number;
  month_expenses: number;
  recent_transactions: DashboardTransaction[];
  period: {
    month_start: string;
    month_end: string;
  };
}

export const getDashboardSummary = async (
  householdId?: number | null,
): Promise<DashboardSummary> => {
  const params = new URLSearchParams();
  if (householdId) params.append("household_id", householdId.toString());
  const qs = params.toString();
  const response = await api.get(
    qs ? `/api/v1/analytics/dashboard?${qs}` : "/api/v1/analytics/dashboard",
  );
  return response.data;
};

// Category Expenses by Month API
export interface CategoryExpenseCategory {
  id: number | null;
  name: string;
  color: string;
}

export interface CategoryExpenseMonth {
  month: number;
  label: string;
  categories: Record<string, number>;
  total: number;
}

export interface CategoryExpensesMonthlyData {
  year: number;
  categories: CategoryExpenseCategory[];
  months: CategoryExpenseMonth[];
  grand_total: number;
}

export const getCategoryExpensesMonthly = async (
  year: number,
  householdId?: number | null,
): Promise<CategoryExpensesMonthlyData> => {
  const params = new URLSearchParams();
  params.append("year", year.toString());
  if (householdId) params.append("household_id", householdId.toString());
  const response = await api.get(
    `/api/v1/analytics/category-expenses-monthly?${params.toString()}`,
  );
  return response.data;
};

// Import History API
export interface ImportSession {
  id: number;
  account_id: number;
  account_name: string;
  filename: string | null;
  parser_type: string;
  status: string;
  total_rows: number;
  created_count: number;
  skipped_count: number;
  error_count: number;
  created_at: string;
}

export interface ImportSessionTransaction {
  id: number;
  account_id: number;
  account_name: string;
  transaction_type: string;
  amount: number;
  description: string;
  transaction_date: string;
  category_id: number | null;
  created_at: string;
}

export interface ImportSessionDetail {
  session: {
    id: number;
    filename: string | null;
    parser_type: string;
    status: string;
    created_at: string;
  };
  transactions: ImportSessionTransaction[];
}

export const getImportSessions = async (): Promise<ImportSession[]> => {
  const response = await api.get("/api/v1/transactions/import-sessions");
  return response.data;
};

export const getImportSessionTransactions = async (
  sessionId: number,
): Promise<ImportSessionDetail> => {
  const response = await api.get(
    `/api/v1/transactions/import-sessions/${sessionId}/transactions`,
  );
  return response.data;
};

// Category Rules API
export interface CategoryRule {
  id: number;
  category_id: number;
  category_name: string;
  pattern: string;
  pattern_type: "keyword" | "exact" | "regex";
  priority: number;
  is_active: boolean;
}

export interface CategoryRuleCreate {
  category_id: number;
  pattern: string;
  pattern_type: "keyword" | "exact" | "regex";
  priority: number;
}

export interface CategoryRuleUpdate {
  pattern?: string;
  pattern_type?: "keyword" | "exact" | "regex";
  priority?: number;
  is_active?: boolean;
}

export const getCategoryRules = async (): Promise<CategoryRule[]> => {
  const response = await api.get("/api/v1/categories/rules");
  return response.data;
};

export const createCategoryRule = async (
  data: CategoryRuleCreate,
): Promise<CategoryRule> => {
  const response = await api.post("/api/v1/categories/rules", data);
  return response.data;
};

export const updateCategoryRule = async (
  ruleId: number,
  data: CategoryRuleUpdate,
): Promise<CategoryRule> => {
  const response = await api.patch(`/api/v1/categories/rules/${ruleId}`, data);
  return response.data;
};

export const deleteCategoryRule = async (ruleId: number): Promise<void> => {
  await api.delete(`/api/v1/categories/rules/${ruleId}`);
};

// Transaction API
export interface Transaction {
  id: number;
  account_id: number;
  account_name: string;
  account_household_id?: number | null;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  transaction_type: "income" | "expense" | "transfer" | "card_payment" | "refund";
  amount: number;
  description: string;
  notes: string | null;
  transaction_date: string;
  created_at: string | null;
  splitwise_split: boolean;
  source?: TransactionSource;
  user_id?: number;
}

export type TransactionSource =
  | "csv"
  | "simplefin"
  | "manual"
  | "system";

export interface TransactionFilters {
  start_date?: string;
  end_date?: string;
  account_ids?: number[];
  category_ids?: number[];
  transaction_type?: "income" | "expense" | "transfer" | "card_payment" | "refund";
}

export const getTransactions = async (
  filters?: TransactionFilters,
): Promise<Transaction[]> => {
  const params = new URLSearchParams();
  if (filters?.start_date) params.append("start_date", filters.start_date);
  if (filters?.end_date) params.append("end_date", filters.end_date);
  if (filters?.account_ids && filters.account_ids.length > 0)
    params.append("account_id", filters.account_ids.join(","));
  if (filters?.category_ids && filters.category_ids.length > 0)
    params.append("category_id", filters.category_ids.join(","));
  if (filters?.transaction_type)
    params.append("transaction_type", filters.transaction_type);

  const response = await api.get(`/api/v1/transactions?${params.toString()}`);
  return response.data;
};

export const deleteTransaction = async (
  transactionId: number,
): Promise<void> => {
  await api.delete(`/api/v1/transactions/${transactionId}`);
};

export const updateTransactionCategory = async (
  transactionId: number,
  categoryId: number | null,
): Promise<{
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
}> => {
  const response = await api.patch(`/api/v1/transactions/${transactionId}`, {
    category_id: categoryId,
  });
  return response.data;
};

export const updateTransactionNotes = async (
  transactionId: number,
  notes: string,
): Promise<{ id: number; notes: string | null }> => {
  const response = await api.patch(`/api/v1/transactions/${transactionId}`, {
    notes,
  });
  return response.data;
};

export const updateTransactionType = async (
  transactionId: number,
  transactionType: "income" | "expense" | "transfer" | "card_payment" | "refund",
): Promise<{
  id: number;
  transaction_type: "income" | "expense" | "transfer" | "card_payment" | "refund";
}> => {
  const response = await api.patch(`/api/v1/transactions/${transactionId}`, {
    transaction_type: transactionType,
  });
  return response.data;
};

export const mergeTransactions = async (
  transactionIds: number[],
  primaryId?: number,
): Promise<{
  id: number;
  amount: number;
  transaction_type: string;
  description: string;
  transaction_date: string;
  merged_count: number;
  deleted_ids: number[];
}> => {
  const response = await api.post("/api/v1/transactions/merge", {
    transaction_ids: transactionIds,
    primary_id: primaryId,
  });
  return response.data;
};

// Splitwise Integration API

export interface SplitwiseCredentials {
  api_key: string;
}

export interface SplitwiseCredentialsStatus {
  is_active: boolean;
  last_verified_at: string | null;
  user_info: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
  } | null;
}

export interface SplitwiseFriend {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string;
  balance: Array<{ currency_code: string; amount: number }>;
}

export interface SplitwiseGroupMember {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
}

export interface SplitwiseGroup {
  id: number;
  name: string;
  members: SplitwiseGroupMember[];
}

export interface SplitwiseExpenseCreate {
  transaction_ids: number[];
  split_type: "equal" | "exact" | "percent";
  participants: Array<{
    user_id: number;
    owed_share: number;
    paid_share?: number;
  }>;
  group_id?: number;
  description?: string;
}

export interface SplitwiseExpenseResult {
  total: number;
  successful: number;
  failed: number;
  results: Array<{
    transaction_id: number;
    status: "success" | "error";
    splitwise_id?: number;
    url?: string;
    error?: string;
  }>;
}

export const getSplitwiseCredentials =
  async (): Promise<SplitwiseCredentialsStatus> => {
    const response = await api.get("/api/v1/settings/splitwise/credentials");
    return response.data;
  };

export const updateSplitwiseCredentials = async (
  credentials: SplitwiseCredentials,
): Promise<SplitwiseCredentialsStatus> => {
  const response = await api.post(
    "/api/v1/settings/splitwise/credentials",
    credentials,
  );
  return response.data;
};

export const deleteSplitwiseCredentials = async (): Promise<void> => {
  await api.delete("/api/v1/settings/splitwise/credentials");
};

export const getSplitwiseFriends = async (): Promise<SplitwiseFriend[]> => {
  const response = await api.get("/api/v1/settings/splitwise/friends");
  return response.data;
};

export const getSplitwiseGroups = async (): Promise<SplitwiseGroup[]> => {
  const response = await api.get("/api/v1/settings/splitwise/groups");
  return response.data;
};

export const createSplitwiseExpenses = async (
  request: SplitwiseExpenseCreate,
): Promise<SplitwiseExpenseResult> => {
  const response = await api.post(
    "/api/v1/settings/splitwise/expenses",
    request,
  );
  return response.data;
};

// ─── Net Worth Types ────────────────────────────────────────────────────────

export interface ManualBalanceUpdate {
  balance: number;
  interest_earned?: number;
  as_of_date?: string; // ISO date "YYYY-MM-DD"; defaults to today server-side
  note?: string;
}

export interface BalanceSnapshot {
  id: number;
  account_id: number;
  balance: number;
  snapshot_date: string;
  snapshot_type: string;
  period_year: number;
  period_month: number;
}

export interface CreatedInterestTxn {
  id: number;
  amount: number;
  description: string;
  transaction_date: string;
  category_id: number;
}

export interface ManualBalanceResponse {
  snapshot: BalanceSnapshot;
  interest_transaction: CreatedInterestTxn | null;
  account_current_balance: number;
}

export interface AccountSummary {
  id: number;
  name: string;
  balance: number;
}

export interface AccountTypeTotal {
  account_type: string;
  total: number;
  is_liability: boolean;
  accounts: AccountSummary[];
}

export interface NetWorthDelta {
  mom_abs: number | null;
  mom_pct: number | null;
  yoy_abs: number | null;
  yoy_pct: number | null;
}

export interface NetWorthCurrent {
  total: number;
  assets: number;
  liabilities: number;
  as_of: string;
  by_type: AccountTypeTotal[];
  delta: NetWorthDelta;
  sparkline: number[];
}

export interface NetWorthHistoryPoint {
  period: string; // "YYYY-MM"
  assets: number;
  liabilities: number;
  net: number;
}

export interface SavingsGoalProjection {
  months_to_target: number | null;
  projected_date: string | null; // ISO date "YYYY-MM-DD"
  reason: string | null;
}

export interface SavingsGoal {
  id: number;
  name: string;
  target_amount: number;
  target_date: string | null; // ISO date "YYYY-MM-DD"
  account_id: number | null;
  created_at: string;
  updated_at: string | null;
  current_amount: number;
  progress_pct: number;
  projection: SavingsGoalProjection;
}

export interface SavingsGoalCreate {
  name: string;
  target_amount: number;
  target_date?: string;
  account_id?: number;
}

export interface SavingsGoalUpdate {
  name?: string;
  target_amount?: number;
  target_date?: string;
  account_id?: number;
}

// ─── Net Worth API Functions ────────────────────────────────────────────────

export const getCurrentNetWorth = async (
  householdId?: number | null,
): Promise<NetWorthCurrent> => {
  const params = new URLSearchParams();
  if (householdId) params.append("household_id", householdId.toString());
  const qs = params.toString();
  const response = await api.get(
    qs ? `/api/v1/net-worth/current?${qs}` : "/api/v1/net-worth/current",
  );
  return response.data;
};

export const getNetWorthHistory = async (
  months: number = 24,
): Promise<NetWorthHistoryPoint[]> => {
  const response = await api.get(
    `/api/v1/net-worth/history?months=${months}`,
  );
  return response.data;
};

export const listSavingsGoals = async (): Promise<SavingsGoal[]> => {
  const response = await api.get("/api/v1/net-worth/goals");
  return response.data;
};

export const createSavingsGoal = async (
  data: SavingsGoalCreate,
): Promise<SavingsGoal> => {
  const response = await api.post("/api/v1/net-worth/goals", data);
  return response.data;
};

export const updateSavingsGoal = async (
  id: number,
  data: SavingsGoalUpdate,
): Promise<SavingsGoal> => {
  const response = await api.patch(`/api/v1/net-worth/goals/${id}`, data);
  return response.data;
};

// Per lead directive 1: backend returns 200 + { message: string }, NOT 204
export const deleteSavingsGoal = async (
  id: number,
): Promise<{ message: string }> => {
  const response = await api.delete(`/api/v1/net-worth/goals/${id}`);
  return response.data;
};

export const updateAccountBalance = async (
  accountId: number,
  data: ManualBalanceUpdate,
): Promise<ManualBalanceResponse> => {
  const response = await api.post(
    `/api/v1/accounts/${accountId}/balance-update`,
    data,
  );
  return response.data;
};

// ─── Self-managed accounts ──────────────────────────────────────────────────

export interface SelfManagedDeposit {
  amount: number;
  as_of_date?: string;
  note?: string;
}

export interface SelfManagedWithdrawal {
  amount: number;
  as_of_date?: string;
  note?: string;
}

export interface SelfManagedRateChange {
  new_rate: number; // decimal, e.g. 0.045 for 4.5%
  effective_date: string;
}

export interface RateHistoryEntry {
  id: number;
  rate: number;
  effective_date: string;
  created_at: string;
}

export interface SelfManagedAdjustmentResponse {
  snapshot: BalanceSnapshot | null;
  transaction: CreatedInterestTxn | null;
  rate_history: RateHistoryEntry | null;
  account_current_balance: number;
  account_interest_rate: number | null;
}

export const depositToSelfManaged = async (
  accountId: number,
  data: SelfManagedDeposit,
): Promise<SelfManagedAdjustmentResponse> => {
  const response = await api.post(`/api/v1/accounts/${accountId}/deposit`, data);
  return response.data;
};

export const withdrawFromSelfManaged = async (
  accountId: number,
  data: SelfManagedWithdrawal,
): Promise<SelfManagedAdjustmentResponse> => {
  const response = await api.post(`/api/v1/accounts/${accountId}/withdraw`, data);
  return response.data;
};

export const changeSelfManagedRate = async (
  accountId: number,
  data: SelfManagedRateChange,
): Promise<SelfManagedAdjustmentResponse> => {
  const response = await api.post(
    `/api/v1/accounts/${accountId}/rate-change`,
    data,
  );
  return response.data;
};

export const listRateHistory = async (
  accountId: number,
): Promise<RateHistoryEntry[]> => {
  const response = await api.get(
    `/api/v1/accounts/${accountId}/rate-history`,
  );
  return response.data;
};

// =============================================================================
// Households API
// =============================================================================

export type HouseholdRole = "admin" | "member";
export type HouseholdInvitationStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "cancelled";

export interface HouseholdSummary {
  id: number;
  name: string;
  role: HouseholdRole;
  member_count: number;
  created_at: string;
}

export interface HouseholdMember {
  user_id: number;
  username: string;
  email: string;
  role: HouseholdRole;
  joined_at: string;
}

export interface HouseholdDetail {
  id: number;
  name: string;
  role: HouseholdRole;
  members: HouseholdMember[];
  created_at: string;
}

export interface HouseholdInvitation {
  id: number;
  household_id: number;
  household_name: string;
  inviter_user_id: number;
  inviter_username: string;
  invitee_user_id: number;
  status: HouseholdInvitationStatus;
  created_at: string;
  responded_at: string | null;
}

export const listHouseholds = async (): Promise<HouseholdSummary[]> => {
  const response = await api.get("/api/v1/households");
  return response.data;
};

export const createHousehold = async (
  name: string,
): Promise<HouseholdSummary> => {
  const response = await api.post("/api/v1/households", { name });
  return response.data;
};

export const getHousehold = async (
  householdId: number,
): Promise<HouseholdDetail> => {
  const response = await api.get(`/api/v1/households/${householdId}`);
  return response.data;
};

export const renameHousehold = async (
  householdId: number,
  name: string,
): Promise<HouseholdSummary> => {
  const response = await api.patch(`/api/v1/households/${householdId}`, {
    name,
  });
  return response.data;
};

export const deleteHousehold = async (householdId: number): Promise<void> => {
  await api.delete(`/api/v1/households/${householdId}`);
};

export const inviteToHousehold = async (
  householdId: number,
  emailOrUsername: string,
): Promise<HouseholdInvitation> => {
  const response = await api.post(
    `/api/v1/households/${householdId}/invitations`,
    { email_or_username: emailOrUsername },
  );
  return response.data;
};

export const listHouseholdInvitations = async (
  householdId: number,
): Promise<HouseholdInvitation[]> => {
  const response = await api.get(
    `/api/v1/households/${householdId}/invitations`,
  );
  return response.data;
};

export const cancelHouseholdInvitation = async (
  householdId: number,
  invitationId: number,
): Promise<void> => {
  await api.delete(
    `/api/v1/households/${householdId}/invitations/${invitationId}`,
  );
};

export const removeHouseholdMember = async (
  householdId: number,
  userId: number,
): Promise<void> => {
  await api.delete(`/api/v1/households/${householdId}/members/${userId}`);
};

export const listReceivedInvitations = async (): Promise<
  HouseholdInvitation[]
> => {
  const response = await api.get("/api/v1/households/invitations/received");
  return response.data;
};

export const acceptInvitation = async (
  invitationId: number,
): Promise<HouseholdSummary> => {
  const response = await api.post(
    `/api/v1/households/invitations/${invitationId}/accept`,
  );
  return response.data;
};

export const declineInvitation = async (
  invitationId: number,
): Promise<HouseholdInvitation> => {
  const response = await api.post(
    `/api/v1/households/invitations/${invitationId}/decline`,
  );
  return response.data;
};

// ---------------------------------------------------------------------------
// SimpleFIN Bridge integration
// ---------------------------------------------------------------------------

export interface SimpleFINStatus {
  connected: boolean;
  last_synced_at: string | null;
  last_error: string | null;
}

export type SimpleFINAccountStatus = "unmapped" | "mapped" | "synced_by_other";

export interface SimpleFINAccount {
  simplefin_account_id: string;
  name: string;
  org_name: string;
  currency: string;
  balance: number | null;
  status: SimpleFINAccountStatus;
  account_id: number | null;
  account_name: string | null;
}

export interface SimpleFINAccountsResponse {
  accounts: SimpleFINAccount[];
  errors: string[];
}

export type SimpleFINTransactionType =
  | "income"
  | "expense"
  | "transfer"
  | "card_payment"
  | "refund";

export interface SimpleFINPreviewTransaction {
  simplefin_id: string;
  account_id: number;
  account_name: string;
  date: string;
  description: string;
  amount: number;
  original_amount: number;
  type: SimpleFINTransactionType;
  suggested_category_id: number | null;
  suggested_category: string | null;
  is_duplicate: boolean;
  possible_duplicate: boolean;
  is_transfer_candidate: boolean;
  transfer_target_account_id: number | null;
  transfer_target_account: string | null;
}

export interface SimpleFINPreviewResponse {
  start_date: string;
  end_date: string;
  total_transactions: number;
  duplicate_count: number;
  already_imported: number;
  transactions: SimpleFINPreviewTransaction[];
  accounts: SimpleFINPreviewAccount[];
  errors: string[];
}

export interface SimpleFINDateRange {
  days?: number | null;
  /** YYYY-MM-DD. When either date is set it overrides `days`. */
  start_date?: string | null;
  /** YYYY-MM-DD, inclusive. Defaults to today server-side. */
  end_date?: string | null;
  /** Preview only: bypass the server's short-lived fetch cache and re-query SimpleFIN. */
  refresh?: boolean;
  /** Local account ids to sync; null/omitted = every linked account. */
  account_ids?: number[] | null;
  /** Fetch the whole requested window even where an account is already synced. */
  ignore_synced?: boolean;
}

export interface LinkedSimpleFINAccount {
  account_id: number;
  name: string;
  simplefin_account_id: string;
  /** Date range already imported for this account (YYYY-MM-DD), or null if never synced. */
  synced_from: string | null;
  synced_to: string | null;
}

export interface SimpleFINPreviewAccount {
  account_id: number;
  name: string;
  synced_from: string | null;
  synced_to: string | null;
  /** The sub-ranges actually requested from SimpleFIN for this account. */
  fetch_ranges: { start: string; end: string }[];
  up_to_date: boolean;
}

export interface SimpleFINConfirmRequest extends SimpleFINDateRange {
  category_mappings: Record<string, number | null>;
  type_overrides: Record<string, string>;
  excluded_ids: string[];
  skip_duplicates?: boolean;
}

export interface SimpleFINConfirmResponse {
  created: number;
  skipped: number;
  errors: number;
  already_imported: number;
  simplefin_errors: string[];
  /** False when SimpleFIN reported errors, so the synced range was not advanced. */
  coverage_updated: boolean;
}

export const getSimpleFINStatus = async (): Promise<SimpleFINStatus> => {
  const response = await api.get("/api/v1/simplefin/status");
  return response.data;
};

export const connectSimpleFIN = async (setupToken: string): Promise<void> => {
  await api.post("/api/v1/simplefin/connect", { setup_token: setupToken });
};

export const disconnectSimpleFIN = async (): Promise<void> => {
  await api.delete("/api/v1/simplefin/connection");
};

export const getSimpleFINAccounts =
  async (): Promise<SimpleFINAccountsResponse> => {
    const response = await api.get("/api/v1/simplefin/accounts");
    return response.data;
  };

export const mapSimpleFINAccount = async (
  simplefinAccountId: string,
  accountId: number | null,
): Promise<void> => {
  await api.put(
    `/api/v1/simplefin/accounts/${encodeURIComponent(simplefinAccountId)}/map`,
    { account_id: accountId },
  );
};

export const getLinkedSimpleFINAccounts = async (): Promise<
  LinkedSimpleFINAccount[]
> => {
  const response = await api.get("/api/v1/simplefin/linked-accounts");
  return response.data.accounts;
};

export const previewSimpleFINSync = async (
  range: SimpleFINDateRange = {},
): Promise<SimpleFINPreviewResponse> => {
  const response = await api.post("/api/v1/simplefin/sync/preview", {
    days: range.days ?? null,
    start_date: range.start_date || null,
    end_date: range.end_date || null,
    refresh: range.refresh ?? false,
    account_ids: range.account_ids ?? null,
    ignore_synced: range.ignore_synced ?? false,
  });
  return response.data;
};

export const confirmSimpleFINSync = async (
  request: SimpleFINConfirmRequest,
): Promise<SimpleFINConfirmResponse> => {
  const response = await api.post("/api/v1/simplefin/sync/confirm", request);
  return response.data;
};

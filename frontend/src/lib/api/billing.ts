import { apiFetch } from "@/lib/api/client";

export type PlanCode = "FREE" | "PRO" | "TEAM" | "ENTERPRISE";
export type BillingCycle = "MONTHLY" | "ANNUAL";
export type PaymentProvider = "midtrans" | "xendit";

export interface PlanPublic {
  plan_code: PlanCode;
  name: string;
  tagline: string;
  monthly_price_idr: number;
  annual_price_idr: number;
  max_documents: number;
  max_ai_queries_per_month: number;
  max_members: number;
  compliance_export_enabled: boolean;
  contact_sales: boolean;
  features: string[];
}

export interface PlanListResponse {
  items: PlanPublic[];
}

export interface UsageSummary {
  documents_used: number;
  documents_limit: number;
  ai_queries_used_month: number;
  ai_queries_limit_month: number;
  members_used: number;
  members_limit: number;
  month_label: string;
}

export interface WorkspaceSubscriptionPublic {
  id: string | null;
  workspace_id: string;
  plan_code: string;
  plan_name: string;
  status: string;
  billing_cycle: string;
  payment_provider: string;
  cancel_at_period_end: boolean;
  current_period_start: string | null;
  current_period_end: string | null;
  grace_until: string | null;
  migration_pending: boolean;
}

export interface PaymentTransactionPublic {
  id: string;
  workspace_id: string;
  plan_code: string;
  billing_cycle: string;
  provider: string;
  invoice_number: string;
  external_reference: string;
  amount_idr: number;
  currency: string;
  status: string;
  payment_method: string | null;
  checkout_url: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface BillingOverviewResponse {
  subscription: WorkspaceSubscriptionPublic;
  plan: PlanPublic;
  usage: UsageSummary;
  transactions: PaymentTransactionPublic[];
  payment_gateway_configured: boolean;
  active_payment_provider: string;
}

export interface CheckoutResponse {
  transaction: PaymentTransactionPublic;
  checkout_url: string;
  reused_idempotent_transaction: boolean;
  sandbox_mode: boolean;
  notice: string;
}

export interface CancelSubscriptionResponse {
  subscription: WorkspaceSubscriptionPublic;
  message: string;
}

export interface InvoiceDetailResponse {
  transaction_id: string;
  invoice_number: string;
  workspace_id: string;
  workspace_name: string;
  plan_code: string;
  plan_name: string;
  billing_cycle: string;
  provider: string;
  amount_idr: number;
  currency: string;
  status: string;
  payment_method: string | null;
  external_reference: string;
  issued_at: string;
  paid_at: string | null;
}

export async function listPublicPlans(): Promise<PlanListResponse> {
  return apiFetch<PlanListResponse>("/api/v1/billing/plans");
}

export async function getWorkspaceBillingOverview(
  workspaceId: string,
): Promise<BillingOverviewResponse> {
  return apiFetch<BillingOverviewResponse>(
    `/api/v1/workspaces/${workspaceId}/billing`,
  );
}

export async function createBillingCheckout(
  workspaceId: string,
  payload: {
    plan_code: "PRO" | "TEAM";
    billing_cycle: BillingCycle;
    provider: PaymentProvider;
    idempotency_key: string;
  },
): Promise<CheckoutResponse> {
  return apiFetch<CheckoutResponse>(
    `/api/v1/workspaces/${workspaceId}/billing/checkout`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function cancelWorkspaceSubscription(
  workspaceId: string,
): Promise<CancelSubscriptionResponse> {
  return apiFetch<CancelSubscriptionResponse>(
    `/api/v1/workspaces/${workspaceId}/billing/cancel`,
    {
      method: "POST",
    },
  );
}

export async function getWorkspaceInvoice(
  workspaceId: string,
  transactionId: string,
): Promise<InvoiceDetailResponse> {
  return apiFetch<InvoiceDetailResponse>(
    `/api/v1/workspaces/${workspaceId}/billing/invoices/${transactionId}`,
  );
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

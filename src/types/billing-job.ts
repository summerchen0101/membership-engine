export type SubscriptionBillingOutcome =
  | "billed"
  | "dry_run_preview"
  | "skipped_not_due"
  | "skipped_inactive"
  | "skipped_duplicate_order"
  | "skipped_cycle_billed"
  | "skipped_no_plan"
  | "error";

export interface SubscriptionBillingResult {
  subscription_id: string;
  outcome: SubscriptionBillingOutcome;
  order_id?: string;
  order_total_cents?: number;
  cycle_id?: string;
  message?: string;
}

export interface BillingJobReport {
  as_of: string;
  dry_run: boolean;
  processed_subscription_ids: string[];
  results: SubscriptionBillingResult[];
}

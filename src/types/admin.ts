import type {
  BillingInterval,
  Order,
  OrderLineSnapshot,
  Subscription,
  User,
} from "./database";

/** "sent" = email_sent_at is set; "not_sent" = paid order exists but no email yet; "unknown" = no paid order */
export type SubscriptionEmailStatus = "sent" | "not_sent" | "unknown";

export interface AdminSubscriptionRow {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string | null;
  plan_name: string;
  plan_id: string;
  status: Subscription["status"];
  started_at: string;
  current_billing_at: string;
  next_billing_at: string;
  addon_summary: string;
  /** Latest paid order linked to this subscription */
  latest_order_id: string | null;
  email_status: SubscriptionEmailStatus;
  email_sent_at: string | null;
}

export interface AdminSubscriptionDetail extends AdminSubscriptionRow {
  user_phone: string | null;
  user_address: string | null;
  user_credit_balance_cents: number;
  addon_items: string[];
}

export interface AdminMemberRow {
  id: string;
  display_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  credit_balance_cents: number;
  subscription_count: number;
  active_subscription_count: number;
  last_subscription_at: string | null;
}

export interface AdminOrderRow {
  id: string;
  user_display: string;
  total_cents: number;
  currency: string;
  status: Order["status"];
  order_status: Order["order_status"];
  payment_status: Order["payment_status"];
  fulfillment_status: Order["fulfillment_status"];
  created_at: string;
  shipped_at: string | null;
  paid_at: string | null;
  shipping_carrier: string | null;
  shipping_method: string | null;
  shipment_no: string | null;
  tracking_number: string | null;
}

export interface AdminOrderDetail extends AdminOrderRow {
  user: Pick<User, "id" | "display_name" | "email" | "phone" | "address">;
  subtotal_cents: number;
  credit_applied_cents: number;
  payment_amount_cents: number;
  refunded_amount_cents: number;
  payment_method: string | null;
  payment_provider: string | null;
  merchant_trade_no: string | null;
  provider_trade_no: string | null;
  payment_requested_at: string | null;
  payment_failed_at: string | null;
  payment_failure_reason: string | null;
  refunded_at: string | null;
  shipping_carrier: string | null;
  shipping_method: string | null;
  shipment_no: string | null;
  delivered_at: string | null;
  return_requested_at: string | null;
  returned_at: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  recipient_email: string | null;
  shipping_address: string | null;
  cvs_store_id: string | null;
  cvs_store_name: string | null;
  cvs_store_address: string | null;
  provider_callback_at: string | null;
  provider_callback_status: string | null;
  payment_attempt_count: number;
  last_payment_attempt_at: string | null;
  billing_period_start: string | null;
  billing_period_end: string | null;
  /** For logistics type/subtype resolution (ecpay_v2 in metadata). */
  metadata: Record<string, unknown>;
  lines: OrderLineSnapshot[];
  addon_lines: OrderLineSnapshot[];
}

export type AdminShipmentRow = AdminOrderRow;

export interface AdminPlanRow {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
  currency: string;
  billing_interval: BillingInterval;
  active: boolean;
}

export interface AdminCreditRow {
  user_id: string;
  user_display: string;
  user_email: string | null;
  balance_cents: number;
  updated_at: string;
}

export interface AdminCreditAdjustmentRow {
  id: string;
  user_id: string;
  user_display: string;
  user_email: string | null;
  delta_cents: number;
  reason: string | null;
  created_at: string;
}

export interface AdminBillingJobRun {
  id: string;
  source: string;
  dry_run: boolean;
  started_at: string;
  finished_at: string;
  status: string;
  processed_count: number;
  billed_count: number;
  skipped_count: number;
  error_count: number;
  summary: string | null;
}

export interface CreateAdminPlanBody {
  slug: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency?: string;
  billing_interval?: BillingInterval;
  trial_days?: number;
  active?: boolean;
  packs_per_month?: number | null;
  homepage_slot?: number | null;
  original_price_cents?: number | null;
  recommended?: boolean;
  card_eyebrow?: string | null;
  monthly_credit_cents?: number | null;
  birthday_credit_cents?: number | null;
  member_day_benefit?: string | null;
  benefit_notes?: string | null;
}

export interface PatchAdminPlanBody {
  slug?: string;
  name?: string;
  description?: string | null;
  price_cents?: number;
  currency?: string;
  billing_interval?: BillingInterval;
  trial_days?: number;
  active?: boolean;
  packs_per_month?: number | null;
  homepage_slot?: number | null;
  original_price_cents?: number | null;
  recommended?: boolean;
  card_eyebrow?: string | null;
  monthly_credit_cents?: number | null;
  birthday_credit_cents?: number | null;
  member_day_benefit?: string | null;
  benefit_notes?: string | null;
}

export interface AdjustAdminCreditBody {
  user_id: string;
  delta_cents: number;
  reason?: string | null;
}

export interface PatchAdminMemberBody {
  display_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

export interface PatchAdminSubscriptionBody {
  plan_id?: string;
  status?: Subscription["status"];
  next_billing_at?: string;
}

export interface PatchAdminProductBody {
  is_addon_allowed?: boolean;
  price_cents?: number;
  addon_price_cents?: number;
  category_id?: string | null;
  /** DB column `active` (same as public API `is_active`). */
  active?: boolean;
}

export interface PatchAdminShipmentBody {
  tracking_number?: string;
  shipping_carrier?: "manual" | "hct" | "ecpay_cvs";
  shipping_method?: string | null;
  shipment_no?: string | null;
  weight_kg?: number | null;
  cvs_store_id?: string | null;
  cvs_store_name?: string | null;
  cvs_store_address?: string | null;
  /** default true when marking from shipments UI */
  mark_shipped?: boolean;
}

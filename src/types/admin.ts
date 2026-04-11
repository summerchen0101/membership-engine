import type {
  BillingInterval,
  Order,
  OrderLineSnapshot,
  Subscription,
  User,
} from "./database";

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
  created_at: string;
  shipped_at: string | null;
  tracking_number: string | null;
}

export interface AdminOrderDetail extends AdminOrderRow {
  user: Pick<User, "id" | "display_name" | "email" | "phone" | "address">;
  subtotal_cents: number;
  credit_applied_cents: number;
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
  tracking_number: string;
  /** default true when marking from shipments UI */
  mark_shipped?: boolean;
}

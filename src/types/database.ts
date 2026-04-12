/** Domain enums — mirror `supabase/migrations/001_initial_schema.sql` */

export type SubscriptionStatus = "active" | "paused" | "cancelled";

export type SubscriptionCycleStatus =
  | "pending"
  | "confirmed"
  | "auto_confirmed"
  | "billed"
  | "skipped";

export type OrderStatus = "draft" | "paid" | "fulfilled" | "cancelled";
export type OrderOperationalStatus =
  | "pending_payment"
  | "paid"
  | "processing"
  | "completed"
  | "cancelled"
  | "refunded";
export type PaymentStatus =
  | "unpaid"
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "partially_refunded";
export type FulfillmentStatus =
  | "unfulfilled"
  | "packing"
  | "shipped"
  | "delivered"
  | "returned";
export type LogisticsProvider = "manual" | "hct" | "ecpay_cvs";

export type ProductType = "subscription_box" | "addon" | "digital";

export type BillingInterval = "month" | "year";

export interface User {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  phone?: string | null;
  address?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  billing_interval: BillingInterval;
  trial_days: number;
  metadata: Record<string, unknown>;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  next_billing_at: string;
  confirmation_lead_days: number;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionCycle {
  id: string;
  subscription_id: string;
  period_start: string;
  period_end: string;
  billing_at: string;
  status: SubscriptionCycleStatus;
  notified_at: string | null;
  user_action_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  /** Base / list price (cents). */
  price_cents: number;
  /** Price charged when item is chosen as subscription add-on (cents). */
  addon_price_cents: number;
  currency: string;
  type: ProductType;
  is_addon_allowed: boolean;
  category_id: string | null;
  /** Joined in API responses when listing with category. */
  category?: ProductCategory | null;
  active: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionAddon {
  id: string;
  subscription_cycle_id: string;
  /** Denormalized for billing / joins — set on write after migration `005`. */
  subscription_id: string;
  product_id: string;
  quantity: number;
  unit_price_cents: number;
  /** Credits committed at confirm time for this line; billing must not deduct again for this amount. */
  credit_used_cents: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

export type UserCreditLotStatus = "active" | "used";

export interface UserCreditLot {
  id: string;
  user_id: string;
  amount_cents: number;
  status: UserCreditLotStatus;
  subscription_cycle_id: string | null;
  created_at: string;
  used_at: string | null;
}

export type OrderLineKind = "subscription_plan" | "addon";

/** Snapshot written at billing time; mirrors `order_line_items` rows. */
export interface OrderLineSnapshot {
  kind: OrderLineKind;
  name: string;
  sku: string | null;
  quantity: number;
  unit_price_cents: number;
  line_total_cents: number;
  subscription_plan_id?: string;
  product_id?: string;
}

export interface Order {
  id: string;
  subscription_cycle_id: string;
  subscription_id: string | null;
  user_id: string;
  status: OrderStatus;
  order_status: OrderOperationalStatus;
  payment_status: PaymentStatus;
  fulfillment_status: FulfillmentStatus;
  subtotal_cents: number;
  credit_applied_cents: number;
  total_cents: number;
  payment_amount_cents: number;
  refunded_amount_cents: number;
  currency: string;
  payment_method: string | null;
  payment_provider: string | null;
  merchant_trade_no: string | null;
  provider_trade_no: string | null;
  payment_requested_at: string | null;
  paid_at: string | null;
  payment_failed_at: string | null;
  payment_failure_reason: string | null;
  refunded_at: string | null;
  shipping_carrier: string | null;
  shipping_method: string | null;
  shipment_no: string | null;
  /** Engine stores `lines` (and optional extras) — see `OrderLineSnapshot`. */
  metadata: Record<string, unknown>;
  billing_period_start: string | null;
  billing_period_end: string | null;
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
  created_at: string;
  updated_at: string;
  /** Admin / fulfillment — null until shipped */
  shipped_at: string | null;
  tracking_number: string | null;
  delivered_at: string | null;
  return_requested_at: string | null;
  returned_at: string | null;
}

export function getOrderLineSnapshots(order: Order): OrderLineSnapshot[] {
  const raw = order.metadata?.lines;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isOrderLineSnapshot);
}

function isOrderLineSnapshot(x: unknown): x is OrderLineSnapshot {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    (o.kind === "subscription_plan" || o.kind === "addon") &&
    typeof o.name === "string" &&
    typeof o.quantity === "number" &&
    typeof o.unit_price_cents === "number" &&
    typeof o.line_total_cents === "number"
  );
}

export interface UserCredit {
  user_id: string;
  balance_cents: number;
  updated_at: string;
}

export interface UserCreditAdjustment {
  id: string;
  user_id: string;
  delta_cents: number;
  reason: string | null;
  created_at: string;
}

/** Composite views for API responses */
export interface SubscriptionAddonWithProduct extends SubscriptionAddon {
  product: Product;
}

export interface SubscriptionDetail {
  subscription: Subscription;
  plan: SubscriptionPlan;
  user: User;
  credits: UserCredit | null;
  pending_cycle: (SubscriptionCycle & { addons: SubscriptionAddonWithProduct[] }) | null;
  recent_cycles: SubscriptionCycle[];
}

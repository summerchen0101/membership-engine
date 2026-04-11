import type { Order, OrderLineSnapshot, Subscription, User } from "./database";

export interface AdminSubscriptionRow {
  id: string;
  user_name: string;
  user_email: string | null;
  plan_name: string;
  status: Subscription["status"];
  next_billing_at: string;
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

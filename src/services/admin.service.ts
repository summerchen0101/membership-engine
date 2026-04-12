import {
  sbAdminAdjustUserCredit,
  sbAdminGetLatestBillingJobRun,
  sbAdminGetLatestLiveBillingJobRunToday,
  sbAdminListMembers,
  sbAdminListCredits,
  sbAdminListRecentCreditAdjustments,
  sbAdminUpdateMember,
  sbAdminUpdateSubscription,
  sbAdminGetOrder,
  sbAdminGetSubscription,
  sbAdminListPlans,
  sbAdminListOrders,
  sbAdminListPendingShipments,
  sbAdminListProducts,
  sbAdminListSubscriptions,
  sbAdminUpdateShipment,
  sbAdminUpdateProduct,
} from "@/lib/supabase/sb-admin";
import type {
  AdminMemberRow,
  AdminCreditAdjustmentRow,
  AdminBillingJobRun,
  AdminCreditRow,
  AdminOrderDetail,
  AdminOrderRow,
  AdminPlanRow,
  AdminShipmentRow,
  AdminSubscriptionDetail,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, Product, UserCredit, UserCreditAdjustment } from "@/types/database";

export async function adminListSubscriptions(): Promise<AdminSubscriptionRow[]> {
  return sbAdminListSubscriptions();
}

export async function adminUpdateSubscription(
  id: string,
  patch: { plan_id?: string; status?: "active" | "paused" | "cancelled"; next_billing_at?: string },
): Promise<boolean> {
  return sbAdminUpdateSubscription(id, patch);
}

export async function adminGetSubscription(id: string): Promise<AdminSubscriptionDetail | null> {
  return sbAdminGetSubscription(id);
}

export async function adminListMembers(): Promise<AdminMemberRow[]> {
  return sbAdminListMembers();
}

export async function adminUpdateMember(
  id: string,
  patch: { display_name?: string | null; email?: string | null; phone?: string | null; address?: string | null },
): Promise<boolean> {
  return sbAdminUpdateMember(id, patch);
}

export async function adminListOrders(): Promise<AdminOrderRow[]> {
  return sbAdminListOrders();
}

export async function adminGetOrder(id: string): Promise<AdminOrderDetail | null> {
  return sbAdminGetOrder(id);
}

export async function adminListProducts(): Promise<Product[]> {
  return sbAdminListProducts();
}

export async function adminListPlans(): Promise<AdminPlanRow[]> {
  return sbAdminListPlans();
}

export async function adminListCredits(): Promise<AdminCreditRow[]> {
  return sbAdminListCredits();
}

export async function adminListRecentCreditAdjustments(): Promise<AdminCreditAdjustmentRow[]> {
  return sbAdminListRecentCreditAdjustments();
}

export async function adminGetLatestBillingJobRun(): Promise<AdminBillingJobRun | null> {
  return sbAdminGetLatestBillingJobRun();
}

export async function adminGetLatestLiveBillingJobRunToday(): Promise<AdminBillingJobRun | null> {
  return sbAdminGetLatestLiveBillingJobRunToday();
}

export async function adminAdjustUserCredit(input: {
  user_id: string;
  delta_cents: number;
  reason?: string | null;
}): Promise<{ credit: UserCredit; adjustment: UserCreditAdjustment }> {
  return sbAdminAdjustUserCredit(input);
}

export async function adminUpdateProduct(
  id: string,
  patch: {
    is_addon_allowed?: boolean;
    price_cents?: number;
    addon_price_cents?: number;
    category_id?: string | null;
    active?: boolean;
  },
): Promise<Product | null> {
  return sbAdminUpdateProduct(id, patch);
}

export async function adminListPendingShipments(): Promise<AdminShipmentRow[]> {
  return sbAdminListPendingShipments();
}

export async function adminUpdateShipment(
  orderId: string,
  patch: {
    tracking_number?: string | null;
    shipping_carrier?: string | null;
    shipping_method?: string | null;
    shipment_no?: string | null;
    cvs_store_id?: string | null;
    cvs_store_name?: string | null;
    cvs_store_address?: string | null;
    mark_shipped?: boolean;
    metadata?: Record<string, unknown>;
  },
): Promise<Order | null> {
  return sbAdminUpdateShipment(orderId, patch);
}

import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbAdminAdjustUserCredit,
  sbAdminListCredits,
  sbAdminListRecentCreditAdjustments,
  sbAdminGetOrder,
  sbAdminListPlans,
  sbAdminListOrders,
  sbAdminListPendingShipments,
  sbAdminListProducts,
  sbAdminListSubscriptions,
  sbAdminMarkShipped,
  sbAdminUpdateProduct,
} from "@/lib/supabase/sb-admin";
import type {
  AdminCreditAdjustmentRow,
  AdminCreditRow,
  AdminOrderDetail,
  AdminOrderRow,
  AdminPlanRow,
  AdminShipmentRow,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, Product, UserCredit, UserCreditAdjustment } from "@/types/database";

export async function adminListSubscriptions(): Promise<AdminSubscriptionRow[]> {
  if (isMockDb()) return getMockStore().listAdminSubscriptions();
  return sbAdminListSubscriptions();
}

export async function adminListOrders(): Promise<AdminOrderRow[]> {
  if (isMockDb()) return getMockStore().listAdminOrders();
  return sbAdminListOrders();
}

export async function adminGetOrder(id: string): Promise<AdminOrderDetail | null> {
  if (isMockDb()) return getMockStore().getAdminOrderDetail(id);
  return sbAdminGetOrder(id);
}

export async function adminListProducts(): Promise<Product[]> {
  if (isMockDb()) return getMockStore().listAdminProducts();
  return sbAdminListProducts();
}

export async function adminListPlans(): Promise<AdminPlanRow[]> {
  if (isMockDb()) {
    return getMockStore().listAdminPlans().map((plan) => ({
      id: plan.id,
      slug: plan.slug,
      name: plan.name,
      price_cents: plan.price_cents,
      currency: plan.currency,
      billing_interval: plan.billing_interval,
      active: plan.active,
    }));
  }
  return sbAdminListPlans();
}

export async function adminListCredits(): Promise<AdminCreditRow[]> {
  if (isMockDb()) return getMockStore().listAdminCredits();
  return sbAdminListCredits();
}

export async function adminListRecentCreditAdjustments(): Promise<AdminCreditAdjustmentRow[]> {
  if (isMockDb()) return getMockStore().listRecentCreditAdjustments();
  return sbAdminListRecentCreditAdjustments();
}

export async function adminAdjustUserCredit(input: {
  user_id: string;
  delta_cents: number;
  reason?: string | null;
}): Promise<{ credit: UserCredit; adjustment: UserCreditAdjustment }> {
  if (isMockDb()) return getMockStore().adjustUserCredit(input);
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
  if (isMockDb()) return getMockStore().updateAdminProduct(id, patch);
  return sbAdminUpdateProduct(id, patch);
}

export async function adminListPendingShipments(): Promise<AdminShipmentRow[]> {
  if (isMockDb()) return getMockStore().listAdminPendingShipments();
  return sbAdminListPendingShipments();
}

export async function adminMarkShipped(orderId: string, trackingNumber: string): Promise<Order | null> {
  if (isMockDb()) return getMockStore().markAdminOrderShipped(orderId, trackingNumber);
  return sbAdminMarkShipped(orderId, trackingNumber);
}
